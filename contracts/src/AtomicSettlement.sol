// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "./interfaces/IERC20.sol";
import {ObligationRegistry} from "./ObligationRegistry.sol";
import {ClearingRound} from "./ClearingRound.sol";
import {StableFXAdapter} from "./StableFXAdapter.sol";

/// @title AtomicSettlement
/// @notice Executes an approved clearing round atomically on Arc.
/// @dev Entire round succeeds or reverts — transfers USDC/EURC, marks obligations settled.
contract AtomicSettlement {
    IERC20 public immutable usdc;
    IERC20 public immutable eurc;
    ObligationRegistry public immutable registry;
    ClearingRound public immutable clearing;
    StableFXAdapter public immutable stableFx;

    address public liquidityProvider;
    address public owner;

    event SettlementExecuted(
        uint256 indexed roundId,
        bytes32 indexed roundHash,
        uint256 usdcMoved,
        uint256 eurcMoved,
        uint256 obligationsSettled
    );
    event LiquidityProviderUpdated(address indexed lp);

    error NotOwner();
    error RoundNotApproved();
    error TransferFailed();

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
        stableFx = StableFXAdapter(stableFx_);
        liquidityProvider = liquidityProvider_;
    }

    function setLiquidityProvider(address lp) external onlyOwner {
        liquidityProvider = lp;
        emit LiquidityProviderUpdated(lp);
    }

    /// @notice Atomically settle an approved clearing round.
    /// Participants with negative net positions must have approved token allowances to this contract.
    function settleRound(uint256 roundId) external {
        if (!clearing.isFullyApproved(roundId)) revert RoundNotApproved();

        ClearingRound.NetPosition[] memory positions = clearing.getNetPositions(roundId);
        ClearingRound.FxLeg[] memory legs = clearing.getFxLegs(roundId);
        uint256[] memory obligationIds = clearing.getObligationIds(roundId);

        uint256 usdcMoved;
        uint256 eurcMoved;

        // 1) Pull required deposits from net payers (+ optional LP top-up)
        for (uint256 i = 0; i < positions.length; i++) {
            ClearingRound.NetPosition memory p = positions[i];
            if (p.usdc < 0) {
                uint256 amt = uint256(-p.usdc);
                if (!usdc.transferFrom(p.participant, address(this), amt)) revert TransferFailed();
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
                usdc.approve(address(stableFx), leg.sellAmount);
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
