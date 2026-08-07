// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {ObligationRegistry} from "../src/ObligationRegistry.sol";
import {ClearingRound} from "../src/ClearingRound.sol";
import {StableFXAdapter} from "../src/StableFXAdapter.sol";
import {AtomicSettlement} from "../src/AtomicSettlement.sol";

/// @notice Deploy FXFold contracts to Arc Testnet.
/// Arc Testnet USDC: 0x3600000000000000000000000000000000000000
/// Arc Testnet EURC: 0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a
/// StableFX FxEscrow: 0xd68256f4D69C6BbEcB873D8588AE0Dc6B8E22E10
contract Deploy is Script {
    address constant ARC_USDC = 0x3600000000000000000000000000000000000000;
    address constant ARC_EURC = 0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a;
    address constant ARC_FX_ESCROW = 0xd68256f4D69C6BbEcB873D8588AE0Dc6B8E22E10;

    function run() external {
        address lp = vm.envOr("LIQUIDITY_PROVIDER", msg.sender);
        bool demoMode = vm.envOr("STABLEFX_DEMO_MODE", true);

        vm.startBroadcast();

        ObligationRegistry registry = new ObligationRegistry();
        ClearingRound clearing = new ClearingRound();
        StableFXAdapter adapter = new StableFXAdapter(ARC_FX_ESCROW, demoMode);
        AtomicSettlement settlement =
            new AtomicSettlement(ARC_USDC, ARC_EURC, address(registry), address(clearing), address(adapter), lp);

        vm.stopBroadcast();

        console2.log("ObligationRegistry", address(registry));
        console2.log("ClearingRound", address(clearing));
        console2.log("StableFXAdapter", address(adapter));
        console2.log("AtomicSettlement", address(settlement));
        console2.log("LiquidityProvider", lp);
        console2.log("StableFXDemoMode", demoMode);
    }
}
