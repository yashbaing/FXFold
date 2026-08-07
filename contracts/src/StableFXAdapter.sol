// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "./interfaces/IERC20.sol";

/// @title StableFXAdapter
/// @notice External FX execution layer for FXFold residual demand.
/// @dev Demo mode simulates RFQ fills. Production would call Circle StableFX / FxEscrow.
contract StableFXAdapter {
    address public immutable fxEscrow; // Arc Testnet: 0xd68256f4D69C6BbEcB873D8588AE0Dc6B8E22E10
    bool public demoMode;
    address public owner;

    event RfqQuoted(
        address indexed sellToken,
        address indexed buyToken,
        uint256 sellAmount,
        uint256 buyAmount,
        uint256 rateBps,
        bool demo
    );
    event RfqExecuted(
        address indexed sellToken,
        address indexed buyToken,
        uint256 sellAmount,
        uint256 buyAmount,
        bool demo
    );
    event DemoModeUpdated(bool demoMode);

    error NotOwner();
    error BadAmount();
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address fxEscrow_, bool demoMode_) {
        owner = msg.sender;
        fxEscrow = fxEscrow_;
        demoMode = demoMode_;
    }

    function setDemoMode(bool enabled) external onlyOwner {
        demoMode = enabled;
        emit DemoModeUpdated(enabled);
    }

    /// @notice Mock RFQ quote. Rate is buy/sell in 1e6 fixed-point (e.g. 1.085e6).
    function quoteRfq(address sellToken, address buyToken, uint256 sellAmount, uint256 rateE6)
        external
        returns (uint256 buyAmount)
    {
        if (sellAmount == 0 || rateE6 == 0) revert BadAmount();
        buyAmount = (sellAmount * rateE6) / 1e6;
        uint256 rateBps = (rateE6 * 10_000) / 1e6;
        emit RfqQuoted(sellToken, buyToken, sellAmount, buyAmount, rateBps, demoMode);
    }

    /// @notice Execute residual FX. In demo mode, pulls sell token and pays buy token from this contract inventory.
    function executeRfq(address sellToken, address buyToken, uint256 sellAmount, uint256 buyAmount)
        external
        returns (bool)
    {
        if (sellAmount == 0 || buyAmount == 0) revert BadAmount();

        if (!IERC20(sellToken).transferFrom(msg.sender, address(this), sellAmount)) revert TransferFailed();

        if (demoMode) {
            // Pay out from adapter inventory (pre-funded for demos)
            if (!IERC20(buyToken).transfer(msg.sender, buyAmount)) revert TransferFailed();
        } else {
            // Production path: integrate Circle StableFX escrow settlement.
            // For hackathon safety we keep the interface stable and revert if live mode lacks wiring.
            revert("StableFX live path: wire FxEscrow RFQ settlement");
        }

        emit RfqExecuted(sellToken, buyToken, sellAmount, buyAmount, demoMode);
        return true;
    }

    function fund(address token, uint256 amount) external {
        if (!IERC20(token).transferFrom(msg.sender, address(this), amount)) revert TransferFailed();
    }

    function rescue(address token, address to, uint256 amount) external onlyOwner {
        if (!IERC20(token).transfer(to, amount)) revert TransferFailed();
    }
}
