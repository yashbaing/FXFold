// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";
import {ObligationRegistry} from "../src/ObligationRegistry.sol";
import {ClearingRound} from "../src/ClearingRound.sol";
import {StableFXAdapter} from "../src/StableFXAdapter.sol";
import {AtomicSettlement} from "../src/AtomicSettlement.sol";

contract FXFoldTest is Test {
    MockERC20 usdc;
    MockERC20 eurc;
    ObligationRegistry registry;
    ClearingRound clearing;
    StableFXAdapter adapter;
    AtomicSettlement settlement;

    address alice = address(0xA11CE);
    address bob = address(0xB0B);
    address carol = address(0xCA501);

    function setUp() public {
        usdc = new MockERC20("USD Coin", "USDC", 6);
        eurc = new MockERC20("Euro Coin", "EURC", 6);
        registry = new ObligationRegistry();
        clearing = new ClearingRound();
        adapter = new StableFXAdapter(address(0xE5C0), true);
        settlement = new AtomicSettlement(
            address(usdc), address(eurc), address(registry), address(clearing), address(adapter), address(this)
        );

        usdc.mint(alice, 1_000_000e6);
        usdc.mint(bob, 1_000_000e6);
        eurc.mint(alice, 1_000_000e6);
        eurc.mint(bob, 1_000_000e6);
        eurc.mint(address(adapter), 5_000_000e6);
        usdc.mint(address(adapter), 5_000_000e6);
    }

    function testBilateralAcceptance() public {
        vm.prank(alice);
        uint256 id = registry.proposeObligation(
            keccak256("inv-1"), alice, bob, 100_000e6, bytes32("USD"), bytes32("USDC"), uint64(block.timestamp + 7 days)
        );
        ObligationRegistry.Obligation memory o = registry.getObligation(id);
        assertEq(uint8(o.status), uint8(ObligationRegistry.Status.Proposed));

        vm.prank(bob);
        registry.acceptObligation(id);
        o = registry.getObligation(id);
        assertEq(uint8(o.status), uint8(ObligationRegistry.Status.Active));
    }

    function testAtomicSettlementRound() public {
        // Alice owes Bob 50k USDC net; Bob owes Alice 40k EURC net — after deposits/transfers
        address[] memory participants = new address[](2);
        participants[0] = alice;
        participants[1] = bob;

        uint256[] memory emptyObligations = new uint256[](0);

        ClearingRound.NetPosition[] memory positions = new ClearingRound.NetPosition[](2);
        positions[0] = ClearingRound.NetPosition({participant: alice, usdc: -50_000e6, eurc: 40_000e6});
        positions[1] = ClearingRound.NetPosition({participant: bob, usdc: 50_000e6, eurc: -40_000e6});

        ClearingRound.FxLeg[] memory legs = new ClearingRound.FxLeg[](0);

        address[] memory depositors = new address[](0);
        uint256[] memory zeros = new uint256[](0);

        bytes32 roundHash = keccak256("round-1");
        uint256 roundId = clearing.proposeRound(
            roundHash, emptyObligations, participants, positions, legs, depositors, zeros, zeros
        );

        vm.prank(alice);
        clearing.approveRound(roundId);
        vm.prank(bob);
        clearing.approveRound(roundId);

        uint256 aliceUsdcBefore = usdc.balanceOf(alice);
        uint256 bobUsdcBefore = usdc.balanceOf(bob);

        // Arc-compatible USDC path: transfer then credit (mock ERC-20 locally)
        vm.startPrank(alice);
        usdc.transfer(address(settlement), 50_000e6);
        settlement.depositUsdc(roundId, 50_000e6);
        vm.stopPrank();

        vm.prank(bob);
        eurc.approve(address(settlement), 40_000e6);

        settlement.settleRound(roundId);

        assertEq(usdc.balanceOf(alice), aliceUsdcBefore - 50_000e6);
        assertEq(usdc.balanceOf(bob), bobUsdcBefore + 50_000e6);
        (, ClearingRound.RoundStatus status,,,,) = clearing.rounds(roundId);
        assertEq(uint8(status), uint8(ClearingRound.RoundStatus.Settled));
    }

    function testStableFxDemoRfq() public {
        vm.startPrank(alice);
        usdc.approve(address(adapter), 10_000e6);
        uint256 buy = adapter.quoteRfq(address(usdc), address(eurc), 10_000e6, 920_000); // ~0.92 EURC per USDC
        assertEq(buy, 9_200e6);
        // Fund path uses transferFrom seller then pays buy token
        usdc.approve(address(adapter), 10_000e6);
        adapter.executeRfq(address(usdc), address(eurc), 10_000e6, 9_200e6);
        vm.stopPrank();
        assertEq(eurc.balanceOf(alice), 1_000_000e6 + 9_200e6);
    }
}
