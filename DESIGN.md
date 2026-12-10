---
name: Chit
description: A receipt-ledger interface for splitting restaurant bills by portions.
colors:
  primary: "#3159d5"
  primary-deep: "#2347bd"
  blue-anchor: "#2649b8"
  blue-mid: "#536fc8"
  blue-soft: "#eaf0ff"
  blue-pale: "#edf1ff"
  muted-on-blue: "#e0e7ff"
  focus: "#85a0ff"
  neutral-bg: "#f4f7fb"
  paper: "#ffffff"
  ink: "#172433"
  ink-strong: "#253449"
  muted: "#6a7788"
  rule: "#e3e8ef"
  rule-strong: "#d3dbe6"
  rule-soft: "#edf0f4"
  surface-soft: "#f8f9fc"
  surface-field: "#fbfcfe"
  completion: "#b7e65b"
  completion-bright: "#70a821"
  completion-ink: "#3a5910"
  completion-soft: "#edf6dc"
  danger: "#b84d2e"
  danger-ink: "#8c371e"
  danger-soft: "#fff8f4"
  danger-rule: "#f1d0c3"
  disabled: "#e5e9f0"
typography:
  display:
    fontFamily: "Manrope, Segoe UI, sans-serif"
    fontSize: "clamp(30px, 4vw, 42px)"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.055em"
  display-compact:
    fontFamily: "Manrope, Segoe UI, sans-serif"
    fontSize: "34px"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.055em"
  brand:
    fontFamily: "Manrope, Segoe UI, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    letterSpacing: "-0.07em"
  title:
    fontFamily: "Manrope, Segoe UI, sans-serif"
    fontSize: "20px"
    fontWeight: 800
    letterSpacing: "-0.055em"
  heading:
    fontFamily: "Manrope, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 750
  body:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  body-small:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 500
  body-compact:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 600
  label:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 600
  micro:
    fontFamily: "DM Sans, Segoe UI, sans-serif"
    fontSize: "10px"
    fontWeight: 600
rounded:
  sm: "6px"
  chip: "7px"
  md: "9px"
  lg: "14px"
  circle: "50%"
  pill: "99px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.primary-deep}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "40px"
  receipt-line:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    padding: "15px 17px 13px"
  balance-panel:
    backgroundColor: "{colors.primary-deep}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    padding: "17px 18px 15px"
---

## Overview

**Creative North Star: The Item-to-Person Ledger**

Chit turns a real receipt into a transparent group ledger. Cool, ruled surfaces keep item names and amounts easy to scan; cobalt marks actions and live calculation, while citrus green is reserved for a truly complete split. The interface feels like a precise working tool, not a financial dashboard.

The receipt stays editable from recognition through sharing. Each item keeps its portion controls close, and the remaining value stays visible beside the people and shared adjustments. Sample content is explicitly labeled; no OCR accuracy is promised.

## Colors

The cool neutral ground and white ledger keep long lists legible in restaurant lighting. Cobalt is the action color for upload, assignment, and sharing; deep blue anchors the live balance. Citrus green signals a completed allocation, not decoration. Muted ink handles secondary labels; thin blue-gray rules separate the ledger rows.

**The Completion Color Rule.** Use citrus green only when all receipt portions have been assigned.

## Typography

Manrope carries the app name and primary heading with compact, confident weight; DM Sans handles the working interface, controls, amounts, and supporting text. Numeric fields use tabular figures where calculations are compared.

**The Readable Ledger Rule.** Keep amounts aligned and compact, but never let condensed labels obscure an item's name or a person's total.

## Layout

The content uses a centered working width capped at 1180px. People are added directly below the introduction before the receipt upload and item ledger. The receipt ledger then sits beside a narrower totals-and-extras rail; below 900px the rail moves below the ledger, and below 620px assignment controls wrap beneath each item. The shareable results table remains a distinct, full-width section.

**The Proximity Rule.** Portion controls stay beside the receipt line they change; the outstanding balance stays beside the group totals.

## Elevation & Depth

The interface uses white surfaces over a cool page ground, fine borders, and restrained offset shadows. The balance panel is the one saturated anchor. Avoid glow, glass, or layered shadows that compete with the amount still to assign.

## Shapes

Outer working surfaces use softly rounded corners (14px); controls use tighter corners (9px) and small assignment chips (7px). Rules are thin and quiet; no accent stripe substitutes for clear labels or state.

## Components

- **Primary action:** cobalt fill, white semibold text, clear hover and disabled states.
- **Secondary action:** white fill, blue text, quiet outline.
- **Receipt line:** editable item name, amount, and quantity paired with an assigned-versus-receipt portions status and quick actions to assign the whole item to one diner or divide it equally.
- **Portion control:** compact outlined chip with the diner's initial, an editable allocation field, and half-portion decrement/increment buttons for fine-tuning.
- **Group balance:** deep-blue surface with a large outstanding amount, plain-language state, and a progress bar; completion is announced with the green state.
- **Results table:** aligned columns for item subtotal, equal discount, equal service charge, and amount owed.

## Do's and Don'ts

### Do

- Keep recognized receipt details editable and remind diners to verify them.
- Show outstanding value and unassigned portions together, and show each receipt line's assigned portions against its total.
- Share adjustments equally and make their effect visible per person.
- Preserve keyboard focus, readable contrast, and a usable narrow-screen layout.

### Don't

- Don't imply receipt recognition is authoritative.
- Don't upload a receipt image to an OCR service.
- Don't use completion color before every portion is assigned.
- Don't hide an unassigned receipt line behind an apparently settled total.
