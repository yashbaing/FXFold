// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ObligationRegistry
/// @notice Stores bilaterally accepted trade obligations for FXFold clearing.
/// @dev Both debtor and creditor must accept before an obligation is ACTIVE.
contract ObligationRegistry {
    enum Status {
        None,
        Proposed,
        Active,
        IncludedInRound,
        Settled,
        Cancelled
    }

    struct Obligation {
        bytes32 invoiceId;
        address debtor;
        address creditor;
        uint256 amount; // minor units of invoice currency (scaled 1e6)
        bytes32 invoiceCurrency; // "AED" | "USD" | "EUR"
        bytes32 settlementCurrency; // "USDC" | "EURC"
        uint64 dueDate;
        Status status;
        bool debtorAccepted;
        bool creditorAccepted;
    }

    uint256 public nextId = 1;
    mapping(uint256 => Obligation) public obligations;
    mapping(bytes32 => uint256) public invoiceToObligation;

    event ObligationProposed(
        uint256 indexed obligationId,
        bytes32 indexed invoiceId,
        address indexed debtor,
        address creditor,
        uint256 amount,
        bytes32 invoiceCurrency,
        bytes32 settlementCurrency
    );
    event ObligationAccepted(uint256 indexed obligationId, address indexed accepter);
    event ObligationActivated(uint256 indexed obligationId);
    event ObligationStatusChanged(uint256 indexed obligationId, Status status);

    error InvalidParty();
    error InvalidAmount();
    error InvoiceExists();
    error NotFound();
    error BadStatus();
    error AlreadyAccepted();

    function proposeObligation(
        bytes32 invoiceId,
        address debtor,
        address creditor,
        uint256 amount,
        bytes32 invoiceCurrency,
        bytes32 settlementCurrency,
        uint64 dueDate
    ) external returns (uint256 obligationId) {
        if (debtor == address(0) || creditor == address(0) || debtor == creditor) revert InvalidParty();
        if (amount == 0) revert InvalidAmount();
        if (invoiceToObligation[invoiceId] != 0) revert InvoiceExists();
        if (msg.sender != debtor && msg.sender != creditor) revert InvalidParty();

        obligationId = nextId++;
        Obligation storage o = obligations[obligationId];
        o.invoiceId = invoiceId;
        o.debtor = debtor;
        o.creditor = creditor;
        o.amount = amount;
        o.invoiceCurrency = invoiceCurrency;
        o.settlementCurrency = settlementCurrency;
        o.dueDate = dueDate;
        o.status = Status.Proposed;

        if (msg.sender == debtor) o.debtorAccepted = true;
        else o.creditorAccepted = true;

        invoiceToObligation[invoiceId] = obligationId;

        emit ObligationProposed(
            obligationId, invoiceId, debtor, creditor, amount, invoiceCurrency, settlementCurrency
        );
        emit ObligationAccepted(obligationId, msg.sender);

        if (o.debtorAccepted && o.creditorAccepted) {
            o.status = Status.Active;
            emit ObligationActivated(obligationId);
        }
    }

    function acceptObligation(uint256 obligationId) external {
        Obligation storage o = obligations[obligationId];
        if (o.status == Status.None) revert NotFound();
        if (o.status != Status.Proposed) revert BadStatus();

        if (msg.sender == o.debtor) {
            if (o.debtorAccepted) revert AlreadyAccepted();
            o.debtorAccepted = true;
        } else if (msg.sender == o.creditor) {
            if (o.creditorAccepted) revert AlreadyAccepted();
            o.creditorAccepted = true;
        } else {
            revert InvalidParty();
        }

        emit ObligationAccepted(obligationId, msg.sender);

        if (o.debtorAccepted && o.creditorAccepted) {
            o.status = Status.Active;
            emit ObligationActivated(obligationId);
        }
    }

    function markIncluded(uint256 obligationId) external {
        // Called by ClearingRound via auth pattern — for MVP any active can be marked by settlement orchestrator
        Obligation storage o = obligations[obligationId];
        if (o.status != Status.Active) revert BadStatus();
        o.status = Status.IncludedInRound;
        emit ObligationStatusChanged(obligationId, Status.IncludedInRound);
    }

    function markSettled(uint256 obligationId) external {
        Obligation storage o = obligations[obligationId];
        if (o.status != Status.Active && o.status != Status.IncludedInRound) revert BadStatus();
        o.status = Status.Settled;
        emit ObligationStatusChanged(obligationId, Status.Settled);
    }

    function getObligation(uint256 obligationId) external view returns (Obligation memory) {
        return obligations[obligationId];
    }
}
