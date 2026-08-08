// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "../src/interfaces/IERC20.sol";
import {ClearingRound} from "../src/ClearingRound.sol";
import {AtomicSettlement} from "../src/AtomicSettlement.sol";

/// @notice Propose + approve + deposit USDC + settle on Arc (deposit path).
contract SettleDemoV2 is Script {
    address constant USDC = 0x3600000000000000000000000000000000000000;
    address constant EURC = 0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a;
    address constant CLEARING = 0x8f42A21CaFFAFe13100D1b6EAE0472129159c94C;

    function run() external {
        address settlementAddr = vm.envAddress("SETTLEMENT");
        address a = vm.envAddress("PARTY_A");
        address b = vm.envAddress("PARTY_B");
        uint256 keyA = vm.envUint("KEY_A");
        uint256 keyB = vm.envUint("KEY_B");

        ClearingRound clearing = ClearingRound(CLEARING);
        AtomicSettlement settlement = AtomicSettlement(payable(settlementAddr));

        uint256[] memory obligationIds = new uint256[](2);
        obligationIds[0] = 6;
        obligationIds[1] = 7;

        address[] memory participants = new address[](2);
        participants[0] = a;
        participants[1] = b;

        // A owes 2 USDC, receives 1 EURC; B opposite
        ClearingRound.NetPosition[] memory positions = new ClearingRound.NetPosition[](2);
        positions[0] = ClearingRound.NetPosition({participant: a, usdc: -2_000_000, eurc: 1_000_000});
        positions[1] = ClearingRound.NetPosition({participant: b, usdc: 2_000_000, eurc: -1_000_000});

        ClearingRound.FxLeg[] memory legs = new ClearingRound.FxLeg[](0);
        address[] memory depositors = new address[](0);
        uint256[] memory zeros = new uint256[](0);

        bytes32 roundHash = keccak256("fxfold-settle-demo-v2");

        vm.startBroadcast(keyA);
        uint256 roundId = clearing.proposeRound(
            roundHash, obligationIds, participants, positions, legs, depositors, zeros, zeros
        );
        clearing.approveRound(roundId);
        // Native USDC deposit (2 USDC = 2e18 wei)
        settlement.depositUsdc{value: 2 ether}(roundId, 2_000_000);
        vm.stopBroadcast();

        vm.startBroadcast(keyB);
        clearing.approveRound(roundId);
        IERC20(EURC).approve(settlementAddr, type(uint256).max);
        vm.stopBroadcast();

        vm.startBroadcast(keyA);
        settlement.settleRound(roundId);
        vm.stopBroadcast();

        console2.log("Settled round", roundId);
        console2.log("Settlement", settlementAddr);
    }
}
