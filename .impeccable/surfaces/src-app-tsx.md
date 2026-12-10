---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

## Scope and visitor mode

Single-page, browser-based restaurant receipt splitter. Mode: Operate.

## Audience and task

Diners coordinating the bill after a shared meal. Add diners first, then import a receipt image for English in-browser OCR or enter lines manually, review/edit each item and its assigned-versus-total portion count, assign an item to one person or split it equally, fine-tune manual portions, distribute shared discounts and service charges evenly, and share the final totals.

## Success and content

Every portion has an owner, the visible unassigned value reaches $0.00, and each diner can see their items subtotal, shared discount, service charge, and amount owed. A labeled sample receipt demonstrates the workflow; OCR is an editable starting point rather than verified data.

## Constraints

Receipt images remain in the browser; OCR worker/language data may download. Amounts use USD. No account, remote OCR API, or persistence is in scope. Provide a manual-entry and recoverable error path.

## Direction and memorable moment

A cool-white ruled ledger with ink-blue text, cobalt actions, and citrus-green completion. Put the people roster before receipt upload, then keep item-level assignment controls and portion status adjacent to receipt rows, with shared adjustments and totals in a summary rail that stacks on narrow screens. The signature moment is the live remaining amount reaching zero, followed by a group-chat-ready results table.

## Unresolved decisions

Currency selection, receipt persistence, and OCR languages beyond English are not specified.
