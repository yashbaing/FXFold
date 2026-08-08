// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "./interfaces/IERC20.sol";
import {ObligationRegistry} from "./ObligationRegistry.sol";
import {ClearingRound} from "./ClearingRound.sol";
import {StableFXAdapter} from "./StableFXAdapter.sol";

/// @title AtomicSettlement
/// @notice Executes an approved clearing round atomically on Arc.
/// @dev Arc native USDC cannot be pulled via `transferFrom` when `msg.sender` is a contract
///      (blocklist precompile reverts). Net USDC payers must deposit first via `depositUsdc`
///      (native `msg.value` on Arc, or ERC-20 transfer-then-credit locally). EURC still uses
///      allowance + `transferFrom`.
contract AtomicSettlement {
    IERC20 public immutable usdc;
    IERC20 public immutable eurc;
    ObligationRegistry public immutable registry;
    ClearingRound public immutable clearing;
    StableFXAdapter public immutable stableFx;

    address public liquidityProvider;
    address public owner;

    /// @dev USDC credited toward rounds but not yet consumed by settlement.
    uint256 public reservedUsdc;
    mapping(uint256 => mapping(address => uint256)) public usdcDeposits;

    event SettlementExecuted(
        uint256 indexed roundId,
        bytes32 indexed roundHash,
        uint256 usdcMoved,
        uint256 eurcMoved,
        uint256 obligationsSettled
    );
    event LiquidityProviderUpdated(address indexed lp);
    event UsdcDeposited(uint256 indexed roundId, address indexed participant, uint256 amount);

    error NotOwner();
    error RoundNotApproved();
    error TransferFailed();
    error BadDeposit();
    error InsufficientUsdcDeposit();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(
        address usdc_,
        address eurc_,
        address registry_,
        address clearing_,
        address stableFx_,
        address liquidityProvider_
    ) {
        owner = msg.sender;
        usdc = IERC20(usdc_);
        eurc = IERC20(eurc_);
        registry = ObligationRegistry(registry_);
        clearing = ClearingRound(clearing_);
        stableFx = StableFXAdapter(payable(stableFx_));
        liquidityProvider = liquidityProvider_;
    }

    receive() external payable {}

    function setLiquidityProvider(address lp) external onlyOwner {
        liquidityProvider = lp;
        emit LiquidityProviderUpdated(lp);
    }

    /// @notice Credit USDC toward a clearing round.
    /// @dev On Arc, send native USDC as `msg.value` (18 decimals). `amount` is 6-decimal units;
    ///      if `msg.value > 0`, amount must match `msg.value / 1e12`.
    ///      On mock ERC-20 environments, transfer USDC to this contract first, then call with
    ///      `msg.value == 0` and the 6-decimal `amount`.
    function depositUsdc(uint256 roundId, uint256 amount) external payable {
        if (msg.value > 0) {
            uint256 fromValue = msg.value / 1e12;
            if (fromValue == 0) revert BadDeposit();
            if (amount != 0 && amount != fromValue) revert BadDeposit();
            amount = fromValue;
        } else {
            if (amount == 0) revert BadDeposit();
            uint256 bal = usdc.balanceOf(address(this));
            if (bal < reservedUsdc + amount) revert BadDeposit();
        }

        usdcDeposits[roundId][msg.sender] += amount;
        reservedUsdc += amount;
        emit UsdcDeposited(roundId, msg.sender, amount);
    }

    /// @notice Atomically settle an approved clearing round.
    /// @dev Net USDC payers must have deposited via `depositUsdc`. Net EURC payers must approve EURC.
    function settleRound(uint256 roundId) external {
        if (!clearing.isFullyApproved(roundId)) revert RoundNotApproved();

        ClearingRound.NetPosition[] memory positions = clearing.getNetPositions(roundId);
        ClearingRound.FxLeg[] memory legs = clearing.getFxLegs(roundId);
        uint256[] memory obligationIds = clearing.getObligationIds(roundId);

        uint256 usdcMoved;
        uint256 eurcMoved;

        // 1) Consume USDC deposits + pull EURC from net payers
        for (uint256 i = 0; i < positions.length; i++) {
            ClearingRound.NetPosition memory p = positions[i];
            if (p.usdc < 0) {
                uint256 amt = uint256(-p.usdc);
                if (usdcDeposits[roundId][p.participant] < amt) revert InsufficientUsdcDeposit();
                usdcDeposits[roundId][p.participant] -= amt;
                reservedUsdc -= amt;
                usdcMoved += amt;
            }
            if (p.eurc < 0) {
                uint256 amt = uint256(-p.eurc);
                if (!eurc.transferFrom(p.participant, address(this), amt)) revert TransferFailed();
                eurcMoved += amt;
            }
        }

        // 2) Execute residual external FX via StableFX adapter (demo or live)
        for (uint256 i = 0; i < legs.length; i++) {
            ClearingRound.FxLeg memory leg = legs[i];
            if (!leg.externalLeg) continue;
            if (leg.sellCurrency == bytes32("USDC")) {
                if (address(usdc) == address(stableFx.ARC_USDC())) {
                    // Arc native USDC: push (contract transferFrom is broken)
                    if (!usdc.transfer(address(stableFx), leg.sellAmount)) revert TransferFailed();
                } else {
                    // Local mock USDC: standard approve + pull
                    usdc.approve(address(stableFx), leg.sellAmount);
                }
                stableFx.executeRfq(address(usdc), address(eurc), leg.sellAmount, leg.buyAmount);
                usdcMoved += leg.sellAmount;
                eurcMoved += leg.buyAmount;
            } else {
                eurc.approve(address(stableFx), leg.sellAmount);
                stableFx.executeRfq(address(eurc), address(usdc), leg.sellAmount, leg.buyAmount);
                eurcMoved += leg.sellAmount;
                usdcMoved += leg.buyAmount;
            }
        }

        // 3) Pay net receivers
        for (uint256 i = 0; i < positions.length; i++) {
            ClearingRound.NetPosition memory p = positions[i];
            if (p.usdc > 0) {
                if (!usdc.transfer(p.participant, uint256(p.usdc))) revert TransferFailed();
            }
            if (p.eurc > 0) {
                if (!eurc.transfer(p.participant, uint256(p.eurc))) revert TransferFailed();
            }
        }

        // 4) Mark obligations settled
        for (uint256 i = 0; i < obligationIds.length; i++) {
            registry.markSettled(obligationIds[i]);
        }

        clearing.markSettled(roundId);

        (bytes32 roundHash,,,,,) = clearing.rounds(roundId);
        emit SettlementExecuted(roundId, roundHash, usdcMoved, eurcMoved, obligationIds.length);
    }
}
