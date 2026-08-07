// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";
import {ObligationRegistry} from "../src/ObligationRegistry.sol";
import {ClearingRound} from "../src/ClearingRound.sol";
import {StableFXAdapter} from "../src/StableFXAdapter.sol";
import {AtomicSettlement} from "../src/AtomicSettlement.sol";

/// @notice Local/anvil deploy with mock USDC/EURC for end-to-end contract testing.
contract DeployLocal is Script {
    function run() external {
        vm.startBroadcast();

        MockERC20 usdc = new MockERC20("USD Coin", "USDC", 6);
        MockERC20 eurc = new MockERC20("Euro Coin", "EURC", 6);
        ObligationRegistry registry = new ObligationRegistry();
        ClearingRound clearing = new ClearingRound();
        StableFXAdapter adapter = new StableFXAdapter(address(0xE5C0), true);
        AtomicSettlement settlement = new AtomicSettlement(
            address(usdc),
            address(eurc),
            address(registry),
            address(clearing),
            address(adapter),
            msg.sender
        );

        usdc.mint(msg.sender, 10_000_000e6);
        eurc.mint(msg.sender, 10_000_000e6);
        usdc.mint(address(adapter), 10_000_000e6);
        eurc.mint(address(adapter), 10_000_000e6);

        vm.stopBroadcast();

        console2.log("USDC", address(usdc));
        console2.log("EURC", address(eurc));
        console2.log("ObligationRegistry", address(registry));
        console2.log("ClearingRound", address(clearing));
        console2.log("StableFXAdapter", address(adapter));
        console2.log("AtomicSettlement", address(settlement));
    }
}
