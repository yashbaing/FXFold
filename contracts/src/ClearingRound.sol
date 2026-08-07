// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ClearingRound
/// @notice Stores off-chain FXFold solver output and collects participant approvals.
contract ClearingRound {
    enum RoundStatus {
        None,
        Proposed,
        Approved,
        Settled,
        Cancelled
    }

    struct NetPosition {
        address participant;
        int256 usdc; // positive = receive, negative = pay (6 decimals)
        int256 eurc;
    }

    struct FxLeg {
        address seller; // sells sellCurrency
        address buyer;
        bytes32 sellCurrency;
        bytes32 buyCurrency;
        uint256 sellAmount;
        uint256 buyAmount;
        bool externalLeg; // true = residual via StableFX adapter
    }

    struct Round {
        bytes32 roundHash;
        RoundStatus status;
        uint256 createdAt;
        address proposer;
        uint256[] obligationIds;
        address[] participants;
        uint256 approvalCount;
        uint256 settlementNonce;
    }

    uint256 public nextRoundId = 1;
    mapping(uint256 => Round) public rounds;
    mapping(uint256 => mapping(address => bool)) public approved;
    mapping(uint256 => NetPosition[]) private netPositions;
    mapping(uint256 => FxLeg[]) private fxLegs;
    mapping(uint256 => mapping(address => uint256)) public requiredUsdcDeposit;
    mapping(uint256 => mapping(address => uint256)) public requiredEurcDeposit;

    bytes32 public constant CLEARING_TYPEHASH = keccak256(
        "ClearingApproval(uint256 roundId,bytes32 roundHash,address participant,uint256 nonce)"
    );

    event RoundProposed(uint256 indexed roundId, bytes32 indexed roundHash, address proposer);
    event RoundApproved(uint256 indexed roundId, address indexed participant, uint256 approvalCount);
    event RoundFullyApproved(uint256 indexed roundId);
    event RoundSettled(uint256 indexed roundId);
    event RoundCancelled(uint256 indexed roundId);

    error NotFound();
    error BadStatus();
    error NotParticipant();
    error AlreadyApproved();
    error IncompleteApprovals();

    function proposeRound(
        bytes32 roundHash,
        uint256[] calldata obligationIds,
        address[] calldata participants,
        NetPosition[] calldata positions,
        FxLeg[] calldata legs,
        address[] calldata depositors,
        uint256[] calldata usdcDeposits,
        uint256[] calldata eurcDeposits
    ) external returns (uint256 roundId) {
        require(participants.length > 0, "no participants");
        require(depositors.length == usdcDeposits.length && depositors.length == eurcDeposits.length, "deposit len");

        roundId = nextRoundId++;
        Round storage r = rounds[roundId];
        r.roundHash = roundHash;
        r.status = RoundStatus.Proposed;
        r.createdAt = block.timestamp;
        r.proposer = msg.sender;
        r.obligationIds = obligationIds;
        r.participants = participants;

        for (uint256 i = 0; i < positions.length; i++) {
            netPositions[roundId].push(positions[i]);
        }
        for (uint256 i = 0; i < legs.length; i++) {
            fxLegs[roundId].push(legs[i]);
        }
        for (uint256 i = 0; i < depositors.length; i++) {
            requiredUsdcDeposit[roundId][depositors[i]] = usdcDeposits[i];
            requiredEurcDeposit[roundId][depositors[i]] = eurcDeposits[i];
        }

        emit RoundProposed(roundId, roundHash, msg.sender);
    }

    function approveRound(uint256 roundId) external {
        Round storage r = rounds[roundId];
        if (r.status == RoundStatus.None) revert NotFound();
        if (r.status != RoundStatus.Proposed) revert BadStatus();
        if (!_isParticipant(roundId, msg.sender)) revert NotParticipant();
        if (approved[roundId][msg.sender]) revert AlreadyApproved();

        approved[roundId][msg.sender] = true;
        r.approvalCount += 1;
        emit RoundApproved(roundId, msg.sender, r.approvalCount);

        if (r.approvalCount == r.participants.length) {
            r.status = RoundStatus.Approved;
            emit RoundFullyApproved(roundId);
        }
    }

    /// @notice EIP-712 style digest helper for off-chain signing demos.
    function approvalDigest(uint256 roundId, address participant) public view returns (bytes32) {
        Round storage r = rounds[roundId];
        return keccak256(abi.encode(CLEARING_TYPEHASH, roundId, r.roundHash, participant, r.settlementNonce));
    }

    function markSettled(uint256 roundId) external {
        Round storage r = rounds[roundId];
        if (r.status != RoundStatus.Approved) revert IncompleteApprovals();
        r.status = RoundStatus.Settled;
        emit RoundSettled(roundId);
    }

    function cancelRound(uint256 roundId) external {
        Round storage r = rounds[roundId];
        if (r.status != RoundStatus.Proposed) revert BadStatus();
        require(msg.sender == r.proposer, "only proposer");
        r.status = RoundStatus.Cancelled;
        emit RoundCancelled(roundId);
    }

    function getParticipants(uint256 roundId) external view returns (address[] memory) {
        return rounds[roundId].participants;
    }

    function getObligationIds(uint256 roundId) external view returns (uint256[] memory) {
        return rounds[roundId].obligationIds;
    }

    function getNetPositions(uint256 roundId) external view returns (NetPosition[] memory) {
        return netPositions[roundId];
    }

    function getFxLegs(uint256 roundId) external view returns (FxLeg[] memory) {
        return fxLegs[roundId];
    }

    function isFullyApproved(uint256 roundId) external view returns (bool) {
        Round storage r = rounds[roundId];
        return r.status == RoundStatus.Approved || r.status == RoundStatus.Settled;
    }

    function _isParticipant(uint256 roundId, address who) internal view returns (bool) {
        address[] storage ps = rounds[roundId].participants;
        for (uint256 i = 0; i < ps.length; i++) {
            if (ps[i] == who) return true;
        }
        return false;
    }
}
