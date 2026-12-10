import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Copy,
  FileImage,
  LoaderCircle,
  Minus,
  Plus,
  ReceiptText,
  RotateCcw,
  Share2,
  Trash2,
  Upload,
  UsersRound,
} from "lucide-react";
import { createWorker, PSM } from "tesseract.js";
import { prepareReceiptImage } from "./lib/receipt-image";
import {
  calculateSplit,
  formatMoney,
  parseReceiptServiceCharge,
  parseReceiptText,
  type Adjustment,
  type AdjustmentMode,
  type Diner,
  type ReceiptItem,
} from "./lib/split";

const initialItems: ReceiptItem[] = [
  {
    id: "fries",
    name: "Truffle fries",
    amount: 14,
    quantity: 1,
    allocations: { avery: 0.5, jordan: 0.5 },
  },
  {
    id: "pizza",
    name: "Margherita pizza",
    amount: 26,
    quantity: 1,
    allocations: { avery: 0.5, morgan: 0.5 },
  },
  {
    id: "rigatoni",
    name: "Spicy rigatoni",
    amount: 22,
    quantity: 1,
    allocations: { jordan: 1 },
  },
  {
    id: "lemonade",
    name: "House lemonade",
    amount: 10,
    quantity: 2,
    allocations: { avery: 1, morgan: 1 },
  },
  {
    id: "tiramisu",
    name: "Tiramisu",
    amount: 9,
    quantity: 1,
    allocations: {},
  },
];

const initialDiners: Diner[] = [
  { id: "avery", name: "Avery" },
  { id: "jordan", name: "Jordan" },
  { id: "morgan", name: "Morgan" },
];

const emptyAdjustment: Adjustment = { value: 0, mode: "amount" };
const maxReceiptSize = 12 * 1024 * 1024;

function makeId(): string {
  return crypto.randomUUID();
}

function formatPortions(portions: number): string {
  return String(Number(portions.toFixed(3)));
}

function toShareText(
  receiptName: string,
  diners: Diner[],
  summary: ReturnType<typeof calculateSplit>,
): string {
  const lines = [
    `Dinner split — ${receiptName}`,
    "",
    ...diners.map((diner) => {
      const total = summary.dinerTotals[diner.id];
      return `${diner.name}: ${formatMoney(total.subtotalCents)} - ${formatMoney(total.discountCents)} discount + ${formatMoney(total.serviceCents)} service = ${formatMoney(total.totalCents)}`;
    }),
    "",
    `Receipt total: ${formatMoney(summary.receiptCents)}`,
  ];
  return lines.join("\n");
}

function AdjustmentField({
  label,
  adjustment,
  onChange,
  onModeChange,
}: {
  label: string;
  adjustment: Adjustment;
  onChange: (value: number) => void;
  onModeChange: (mode: AdjustmentMode) => void;
}) {
  return (
    <div className="adjustment-row">
      <label htmlFor={`${label}-value`}>{label}</label>
      <div className="adjustment-controls">
        <div className="amount-input-wrap">
          <span aria-hidden="true">
            {adjustment.mode === "amount" ? "$" : "%"}
          </span>
          <input
            id={`${label}-value`}
            inputMode="decimal"
            min="0"
            onChange={(event) => onChange(Number(event.target.value))}
            step={adjustment.mode === "amount" ? "0.01" : "0.5"}
            type="number"
            value={adjustment.value}
          />
        </div>
        <label className="select-wrap">
          <span className="sr-only">{label} format</span>
          <select
            aria-label={`${label} format`}
            onChange={(event) =>
              onModeChange(event.target.value as AdjustmentMode)
            }
            value={adjustment.mode}
          >
            <option value="amount">Amount</option>
            <option value="percent">Percent</option>
          </select>
          <ChevronDown aria-hidden="true" size={14} />
        </label>
      </div>
    </div>
  );
}

function App() {
  const [items, setItems] = useState(initialItems);
  const [diners, setDiners] = useState(initialDiners);
  const [discount, setDiscount] = useState<Adjustment>({
    value: 6,
    mode: "amount",
  });
  const [serviceCharge, setServiceCharge] = useState<Adjustment>({
    value: 10,
    mode: "percent",
  });
  const [newDinerName, setNewDinerName] = useState("");
  const [receiptName, setReceiptName] = useState("Sample dinner");
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [recognitionProgress, setRecognitionProgress] = useState(0);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [receiptError, setReceiptError] = useState("");
  const [shareError, setShareError] = useState("");
  const [didCopy, setDidCopy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const receiptImageRef = useRef<string | null>(null);

  const summary = useMemo(
    () => calculateSplit(items, diners, discount, serviceCharge),
    [discount, diners, items, serviceCharge],
  );
  const isComplete =
    items.length > 0 &&
    diners.length > 0 &&
    summary.outstandingPortions < 0.001 &&
    !summary.hasOverallocatedItem;
  const shareText = useMemo(
    () => toShareText(receiptName, diners, summary),
    [diners, receiptName, summary],
  );

  useEffect(
    () => () => {
      if (receiptImageRef.current) URL.revokeObjectURL(receiptImageRef.current);
    },
    [],
  );

  function updateItem(itemId: string, patch: Partial<ReceiptItem>) {
    setItems((current) =>
      current.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item,
      ),
    );
  }

  function changePortion(itemId: string, dinerId: string, direction: -1 | 1) {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== itemId) return item;
        const currentPortions = item.allocations[dinerId] ?? 0;
        const totalAssigned = Object.values(item.allocations).reduce(
          (sum, portion) => sum + portion,
          0,
        );
        const available = Math.max(0, item.quantity - totalAssigned);
        const change =
          direction === 1
            ? Math.min(0.5, available)
            : Math.min(0.5, currentPortions);
        if (change <= 0) return item;

        return {
          ...item,
          allocations: {
            ...item.allocations,
            [dinerId]: currentPortions + direction * change,
          },
        };
      }),
    );
  }

  function setPortion(itemId: string, dinerId: string, portions: number) {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== itemId) return item;
        const assignedToOthers = Object.entries(item.allocations).reduce(
          (sum, [assignedDinerId, amount]) =>
            assignedDinerId === dinerId ? sum : sum + amount,
          0,
        );
        const maxPortions = Math.max(0, item.quantity - assignedToOthers);
        const nextPortions = Number.isFinite(portions)
          ? Math.min(maxPortions, Math.max(0, portions))
          : 0;
        return {
          ...item,
          allocations: { ...item.allocations, [dinerId]: nextPortions },
        };
      }),
    );
  }

  function assignItemToDiner(itemId: string, dinerId: string) {
    setItems((current) =>
      current.map((item) =>
        item.id === itemId
          ? { ...item, allocations: { [dinerId]: item.quantity } }
          : item,
      ),
    );
  }

  function splitItemEqually(itemId: string) {
    if (diners.length === 0) return;
    setItems((current) =>
      current.map((item) => {
        if (item.id !== itemId) return item;
        const portionsPerDiner = item.quantity / diners.length;
        const allocations = Object.fromEntries(
          diners.map((diner, index) => [
            diner.id,
            index === diners.length - 1
              ? item.quantity - portionsPerDiner * index
              : portionsPerDiner,
          ]),
        );
        return { ...item, allocations };
      }),
    );
  }

  function addDiner(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newDinerName.trim();
    if (!name) return;
    setDiners((current) => [...current, { id: makeId(), name }]);
    setNewDinerName("");
  }

  function removeDiner(dinerId: string) {
    setDiners((current) => current.filter((diner) => diner.id !== dinerId));
    setItems((current) =>
      current.map((item) => {
        const allocations = { ...item.allocations };
        delete allocations[dinerId];
        return { ...item, allocations };
      }),
    );
  }

  function addItem() {
    setItems((current) => [
      ...current,
      {
        id: makeId(),
        name: "",
        amount: 0,
        quantity: 1,
        allocations: {},
      },
    ]);
  }

  function deleteItem(itemId: string) {
    setItems((current) => current.filter((item) => item.id !== itemId));
  }

  async function recognizeReceipt(file: File) {
    if (!file.type.startsWith("image/")) {
      setReceiptError("Choose an image file, such as a JPG, PNG, or HEIC photo.");
      return;
    }
    if (file.size > maxReceiptSize) {
      setReceiptError("This image is over 12 MB. Choose a smaller receipt photo.");
      return;
    }

    setReceiptError("");
    setShareError("");
    setDiscount(emptyAdjustment);
    setServiceCharge(emptyAdjustment);
    setItems([]);
    setReceiptName(file.name.replace(/\.[^.]+$/, "") || "Uploaded receipt");
    if (receiptImageRef.current) URL.revokeObjectURL(receiptImageRef.current);
    const imageUrl = URL.createObjectURL(file);
    receiptImageRef.current = imageUrl;
    setReceiptImage(imageUrl);
    setRecognitionProgress(0);
    setIsRecognizing(true);

    let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
    try {
      worker = await createWorker("eng", 1, {
        logger: (message) => {
          if (message.status === "recognizing text") {
            setRecognitionProgress(Math.round(message.progress * 100));
          }
        },
      });
      await worker.setParameters({
        preserve_interword_spaces: "1",
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      });
      const preparedImage = await prepareReceiptImage(file);
      const result = await worker.recognize(preparedImage);
      const parsedLines = parseReceiptText(result.data.text);
      const parsedServiceCharge = parseReceiptServiceCharge(result.data.text);
      if (parsedLines.length === 0) {
        setReceiptError(
          "No item lines were recognized. Try a clearer photo, or enter the receipt lines below.",
        );
        return;
      }

      setItems(
        parsedLines.map((line) => ({
          id: makeId(),
          name: line.name,
          amount: line.amount,
          quantity: line.quantity,
          allocations: {},
        })),
      );
      if (parsedServiceCharge !== null) {
        setServiceCharge({ value: parsedServiceCharge, mode: "amount" });
      }
    } catch {
      setReceiptError(
        "Receipt recognition couldn't finish. Check your connection and try again, or enter the lines manually.",
      );
    } finally {
      if (worker) await worker.terminate();
      setIsRecognizing(false);
      setRecognitionProgress(0);
    }
  }

  function handleReceiptChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) void recognizeReceipt(file);
  }

  function startNewSplit() {
    if (receiptImageRef.current) URL.revokeObjectURL(receiptImageRef.current);
    receiptImageRef.current = null;
    setReceiptImage(null);
    setItems([]);
    setDiners([]);
    setDiscount(emptyAdjustment);
    setServiceCharge(emptyAdjustment);
    setReceiptName("New dinner");
    setReceiptError("");
    setShareError("");
    setDidCopy(false);
  }

  async function copyResults() {
    setShareError("");
    setDidCopy(false);
    try {
      try {
        await navigator.clipboard.writeText(shareText);
      } catch {
        const fallbackInput = document.createElement("textarea");
        fallbackInput.value = shareText;
        fallbackInput.setAttribute("readonly", "");
        fallbackInput.style.position = "fixed";
        fallbackInput.style.opacity = "0";
        document.body.append(fallbackInput);
        fallbackInput.select();
        const copied = document.execCommand("copy");
        fallbackInput.remove();
        if (!copied) throw new Error("Clipboard access is unavailable.");
      }
      setDidCopy(true);
      window.setTimeout(() => setDidCopy(false), 2500);
    } catch {
      setShareError(
        "Clipboard access is unavailable. Select the share text below to copy it manually.",
      );
    }
  }

  async function shareResults() {
    setShareError("");
    if (navigator.share) {
      try {
        await navigator.share({ title: "Dinner split", text: shareText });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setShareError("Sharing didn't open. Copy the results table instead.");
      }
      return;
    }
    await copyResults();
  }

  const assignedCents = summary.receiptCents - summary.outstandingCents;
  const currentStep = diners.length === 0 ? 1 : items.length === 0 ? 2 : 3;
  const shouldShowSampleBadge =
    receiptName === "Sample dinner" && !receiptImage && items.length > 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a aria-label="Chit home" className="brand" href="./">
          <span className="brand-mark">
            <ReceiptText aria-hidden="true" size={19} strokeWidth={2.2} />
          </span>
          <span>chit</span>
        </a>
        <div className="topbar-right">
          <span className="privacy-note">
            <span className="privacy-dot" />
            Image stays on your device
          </span>
          <button
            className="button button-quiet button-small"
            disabled={isRecognizing}
            onClick={startNewSplit}
          >
            <RotateCcw aria-hidden="true" size={15} />
            New split
          </button>
        </div>
      </header>

      <main className="page-main">
        <section className="intro-row">
          <div>
            <h1>Dinner, divided fairly.</h1>
            <p className="intro-copy">
              Split the receipt by what everyone actually had.
            </p>
          </div>
          <div className="step-track" aria-label="Split a bill in three steps">
            <span className={`step${currentStep === 1 ? " active" : ""}`}>
              <span>1</span> People
            </span>
            <span className="step-line" />
            <span className={`step${currentStep === 2 ? " active" : ""}`}>
              <span>2</span> Receipt
            </span>
            <span className="step-line" />
            <span className={`step${currentStep === 3 ? " active" : ""}`}>
              <span>3</span> Settle
            </span>
          </div>
        </section>

        <section
          aria-labelledby="people-heading"
          className="side-section people-first"
        >
          <div className="panel-heading side-heading">
            <div className="section-title">
              <UsersRound aria-hidden="true" size={17} />
              <h2 id="people-heading">At the table</h2>
            </div>
            <span className="item-count">{diners.length}</span>
          </div>
          <p className="people-first-note">
            Add everyone who&apos;ll share this bill before uploading the receipt.
          </p>
          <ul className="diner-list">
            {diners.map((diner) => {
              const total = summary.dinerTotals[diner.id];
              return (
                <li className="diner-row" key={diner.id}>
                  <span className="diner-avatar" aria-hidden="true">
                    {diner.name.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                  <label className="sr-only" htmlFor={`${diner.id}-diner-name`}>
                    Diner name
                  </label>
                  <input
                    className="diner-name-input"
                    id={`${diner.id}-diner-name`}
                    onChange={(event) =>
                      setDiners((current) =>
                        current.map((person) =>
                          person.id === diner.id
                            ? { ...person, name: event.target.value }
                            : person,
                        ),
                      )
                    }
                    value={diner.name}
                  />
                  <span className="diner-total">
                    {formatMoney(total?.totalCents ?? 0)}
                  </span>
                  <button
                    aria-label={`Remove ${diner.name || "diner"}`}
                    className="remove-diner"
                    onClick={() => removeDiner(diner.id)}
                    type="button"
                  >
                    <Trash2 aria-hidden="true" size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
          <form className="add-person-form" onSubmit={addDiner}>
            <label className="sr-only" htmlFor="new-diner-name">
              New person's name
            </label>
            <input
              autoComplete="off"
              id="new-diner-name"
              onChange={(event) => setNewDinerName(event.target.value)}
              placeholder="Add a person"
              value={newDinerName}
            />
            <button
              aria-label="Add person"
              className="add-person-button"
              disabled={!newDinerName.trim()}
              type="submit"
            >
              <Plus aria-hidden="true" size={17} />
            </button>
          </form>
        </section>

        <section className="receipt-tools" aria-label="Receipt details">
          <div className="receipt-file-info">
            {receiptImage ? (
              <img alt="" className="receipt-thumbnail" src={receiptImage} />
            ) : (
              <span className="receipt-symbol">
                <FileImage aria-hidden="true" size={19} />
              </span>
            )}
            <div className="receipt-file-copy">
              <span className="receipt-file-name">
                {shouldShowSampleBadge ? "Sample receipt" : receiptName}
              </span>
              <span className="receipt-file-caption">
                {receiptImage
                  ? "Image stays on this device"
                  : "Add a receipt photo or enter items by hand"}
              </span>
            </div>
          </div>
          <div className="receipt-actions">
            <input
              accept="image/*"
              className="sr-only"
              id="receipt-upload"
              onChange={handleReceiptChange}
              ref={fileInputRef}
              type="file"
            />
            <button
              className="button button-secondary"
              disabled={isRecognizing}
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              {isRecognizing ? (
                <LoaderCircle aria-hidden="true" className="spin" size={16} />
              ) : (
                <Upload aria-hidden="true" size={16} />
              )}
              {isRecognizing
                ? `Reading ${recognitionProgress}%`
                : receiptImage
                  ? "Replace photo"
                  : "Upload receipt"}
            </button>
          </div>
        </section>
        {isRecognizing && (
          <div
            aria-label={`Recognizing receipt, ${recognitionProgress}%`}
            className="progress-track"
            role="progressbar"
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={recognitionProgress}
          >
            <span             style={{ transform: `scaleX(${recognitionProgress / 100})` }} />
          </div>
        )}
        {receiptError && (
          <div className="inline-alert" role="alert">
            <AlertCircle aria-hidden="true" size={17} />
            <span>{receiptError}</span>
            <button
              aria-label="Dismiss recognition message"
              className="alert-dismiss"
              onClick={() => setReceiptError("")}
              type="button"
            >
              Dismiss
            </button>
          </div>
        )}
        <p className="ocr-note">
          <CircleHelp aria-hidden="true" size={14} />
          {isRecognizing
            ? "Preparing in-browser recognition. The receipt image stays on this device."
            : "Recognition is a starting point. Check every line before sharing."}
        </p>

        <div className="workspace-grid">
          <section aria-labelledby="items-heading" className="ledger-panel">
            <div className="panel-heading ledger-heading">
              <div>
                <h2 id="items-heading">Receipt items</h2>
                <p>Give every portion a person.</p>
              </div>
              <span className="item-count">
                {items.length} {items.length === 1 ? "item" : "items"}
              </span>
            </div>

            {items.length === 0 ? (
              <div className="empty-items">
                <span className="empty-icon">
                  <ReceiptText aria-hidden="true" size={21} />
                </span>
                <h3>Your receipt starts here</h3>
                <p>Upload a photo, or add each item and amount manually.</p>
                <button className="button button-primary" onClick={addItem} type="button">
                  <Plus aria-hidden="true" size={16} />
                  Add first item
                </button>
              </div>
            ) : (
              <>
                <div className="column-headings">
                  <span>Item / amount</span>
                  <span>Who had it?</span>
                </div>
                <div className="receipt-lines">
                  {items.map((item) => {
                    const assignedPortions = Object.values(
                      item.allocations,
                    ).reduce((sum, portions) => sum + portions, 0);
                    const allocationStatus =
                      assignedPortions <= 0.001
                        ? "empty"
                        : assignedPortions >= item.quantity - 0.001
                          ? "complete"
                          : "partial";
                    const assignedDiners = diners.filter(
                      (diner) => (item.allocations[diner.id] ?? 0) > 0.001,
                    );
                    const singleAssigneeId =
                      assignedDiners.length === 1 &&
                      assignedPortions >= item.quantity - 0.001
                        ? assignedDiners[0].id
                        : "";
                    const isEvenlySplit =
                      diners.length > 0 &&
                      assignedPortions >= item.quantity - 0.001 &&
                      diners.every(
                        (diner) =>
                          Math.abs(
                            (item.allocations[diner.id] ?? 0) -
                              item.quantity / diners.length,
                          ) < 0.001,
                      );
                    return (
                      <article className="receipt-line" key={item.id}>
                        <div className="item-fields">
                          <label className="sr-only" htmlFor={`${item.id}-name`}>
                            Item name
                          </label>
                          <input
                            className="item-name-input"
                            id={`${item.id}-name`}
                            onChange={(event) =>
                              updateItem(item.id, { name: event.target.value })
                            }
                            placeholder="Item name"
                            value={item.name}
                          />
                          <div className="item-meta">
                            <label className="sr-only" htmlFor={`${item.id}-amount`}>
                              Item total in dollars
                            </label>
                            <span>$</span>
                            <input
                              id={`${item.id}-amount`}
                              inputMode="decimal"
                              min="0"
                              onChange={(event) =>
                                updateItem(item.id, {
                                  amount: Math.max(0, Number(event.target.value)),
                                })
                              }
                              step="0.01"
                              type="number"
                              value={item.amount}
                            />
                            <span className="field-divider">·</span>
                            <label className="sr-only" htmlFor={`${item.id}-quantity`}>
                              Number of portions
                            </label>
                            <input
                              aria-label={`Quantity for ${item.name || "item"}`}
                              className="quantity-input"
                              id={`${item.id}-quantity`}
                              max="100"
                              min="0.5"
                              onChange={(event) => {
                                const nextQuantity = Number(event.target.value);
                                updateItem(item.id, {
                                  quantity: Math.max(
                                    0.5,
                                    assignedPortions,
                                    Number.isFinite(nextQuantity)
                                      ? Math.min(100, nextQuantity)
                                      : 0.5,
                                  ),
                                });
                              }}
                              step="0.5"
                              type="number"
                              value={item.quantity}
                            />
                            <span className="quantity-label">portions</span>
                          </div>
                        </div>

                        <div className="assignment-column">
                          <div
                            aria-label={`${formatPortions(assignedPortions)} of ${formatPortions(item.quantity)} portions assigned`}
                            className={`allocation-status allocation-${allocationStatus}`}
                            role="status"
                          >
                            <strong>
                              {formatPortions(assignedPortions)} /{" "}
                              {formatPortions(item.quantity)}
                            </strong>
                            <span>portions assigned</span>
                          </div>
                          {diners.length === 0 ? (
                            <span className="no-diners">Add people to assign</span>
                          ) : (
                            <>
                              <div className="assignment-shortcuts">
                                <label
                                  className="sr-only"
                                  htmlFor={`${item.id}-single-assignee`}
                                >
                                  Assign {item.name || "item"} to one person
                                </label>
                                <select
                                  className="assignment-select"
                                  id={`${item.id}-single-assignee`}
                                  onChange={(event) => {
                                    if (event.target.value) {
                                      assignItemToDiner(
                                        item.id,
                                        event.target.value,
                                      );
                                    }
                                  }}
                                  value={singleAssigneeId}
                                >
                                  <option disabled value="">
                                    All to one person…
                                  </option>
                                  {diners.map((diner) => (
                                    <option key={diner.id} value={diner.id}>
                                      {diner.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  aria-pressed={isEvenlySplit}
                                  className="equal-split-button"
                                  onClick={() => splitItemEqually(item.id)}
                                  type="button"
                                >
                                  <UsersRound aria-hidden="true" size={14} />
                                  Split equally
                                </button>
                              </div>
                              <span className="manual-allocation-label">
                                Or adjust portions
                              </span>
                              <div className="assignments">
                                {diners.map((diner) => {
                                  const portions =
                                    item.allocations[diner.id] ?? 0;
                                  const isFull =
                                    assignedPortions >= item.quantity - 0.001;
                                  return (
                                    <div
                                      className="portion-control"
                                      key={diner.id}
                                    >
                                      <span
                                        className="diner-initial"
                                        aria-hidden="true"
                                      >
                                        {diner.name
                                          .trim()
                                          .charAt(0)
                                          .toUpperCase() || "?"}
                                      </span>
                                      <span className="portion-name">
                                        {diner.name}
                                      </span>
                                      <button
                                        aria-label={`Remove half a portion of ${item.name || "item"} from ${diner.name}`}
                                        className="portion-button"
                                        disabled={portions <= 0}
                                        onClick={() =>
                                          changePortion(item.id, diner.id, -1)
                                        }
                                        type="button"
                                      >
                                        <Minus
                                          aria-hidden="true"
                                          size={13}
                                        />
                                      </button>
                                      <label
                                        className="sr-only"
                                        htmlFor={`${item.id}-${diner.id}-portions`}
                                      >
                                        {diner.name} portions of{" "}
                                        {item.name || "item"}
                                      </label>
                                      <input
                                        className={`portion-input${portions > 0 ? " has-portion" : ""}`}
                                        id={`${item.id}-${diner.id}-portions`}
                                        inputMode="decimal"
                                        min="0"
                                        max={Math.max(
                                          0,
                                          item.quantity -
                                            assignedPortions +
                                            portions,
                                        )}
                                        onChange={(event) =>
                                          setPortion(
                                            item.id,
                                            diner.id,
                                            Number(event.target.value),
                                          )
                                        }
                                        step="any"
                                        type="number"
                                        value={formatPortions(portions)}
                                      />
                                      <button
                                        aria-label={`Add half a portion of ${item.name || "item"} to ${diner.name}`}
                                        className="portion-button"
                                        disabled={isFull}
                                        onClick={() =>
                                          changePortion(item.id, diner.id, 1)
                                        }
                                        type="button"
                                      >
                                        <Plus aria-hidden="true" size={13} />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>
                        <button
                          aria-label={`Remove ${item.name || "item"}`}
                          className="remove-item"
                          onClick={() => deleteItem(item.id)}
                          type="button"
                        >
                          <Trash2 aria-hidden="true" size={15} />
                        </button>
                      </article>
                    );
                  })}
                </div>
                <button className="add-item-button" onClick={addItem} type="button">
                  <Plus aria-hidden="true" size={15} />
                  Add another item
                </button>
              </>
            )}

            <div className="ledger-total">
              <div>
                <span>Receipt total</span>
                <span className="ledger-total-note">Items before shared extras</span>
              </div>
              <strong>{formatMoney(summary.receiptCents)}</strong>
            </div>
          </section>

          <aside className="sidebar" aria-label="Split totals and shared extras">
            <section aria-labelledby="extras-heading" className="side-section extras-section">
              <div className="panel-heading side-heading">
                <div>
                  <h2 id="extras-heading">Shared extras</h2>
                  <p>Split equally across everyone</p>
                </div>
                <span aria-hidden="true" className="extras-glyph">÷</span>
              </div>
              <AdjustmentField
                adjustment={discount}
                label="Discount"
                onChange={(value) => setDiscount((current) => ({ ...current, value }))}
                onModeChange={(mode) =>
                  setDiscount((current) => ({ ...current, mode }))
                }
              />
              <AdjustmentField
                adjustment={serviceCharge}
                label="Service charge"
                onChange={(value) =>
                  setServiceCharge((current) => ({ ...current, value }))
                }
                onModeChange={(mode) =>
                  setServiceCharge((current) => ({ ...current, mode }))
                }
              />
              <p className="extras-footnote">
                {diners.length
                  ? `Discount and service charge are shared equally across ${diners.length} ${diners.length === 1 ? "person" : "people"}.`
                  : "Add people to divide the discount and service charge."}
              </p>
            </section>

            <section
              aria-labelledby="balance-heading"
              className={`balance-panel${isComplete ? " balance-complete" : ""}`}
            >
              <div className="balance-heading-row">
                <h2 id="balance-heading">
                  {isComplete ? "All accounted for" : "Still to assign"}
                </h2>
                {isComplete ? (
                  <CheckCircle2 aria-hidden="true" size={19} />
                ) : (
                  <span className="balance-mark" aria-hidden="true" />
                )}
              </div>
              <div aria-live="polite" className="balance-amount">
                {formatMoney(summary.outstandingCents)}
              </div>
              <p>
                {isComplete
                  ? "Every portion has a person. The split is ready to share."
                  : summary.outstandingPortions > 0
                    ? `${formatPortions(summary.outstandingPortions)} ${summary.outstandingPortions === 1 ? "portion" : "portions"} left across the receipt.`
                    : summary.hasOverallocatedItem
                      ? "An item has too many portions assigned."
                      : items.length === 0
                        ? "Add receipt items to get started."
                        : diners.length === 0
                          ? "Add at least one person to start assigning."
                          : "Assign each receipt portion to finish the split."}
              </p>
              <div className="balance-meter" aria-hidden="true">
                <span
                  style={{
                    transform: `scaleX(${
                      summary.receiptCents > 0
                        ? Math.min(1, assignedCents / summary.receiptCents)
                        : 0
                    })`,
                  }}
                />
              </div>
              <div className="balance-meter-caption">
                <span>{formatMoney(assignedCents)} assigned</span>
                <span>{formatMoney(summary.receiptCents)} total</span>
              </div>
            </section>

            <div className="share-actions">
              <button
                className="button button-primary share-button"
                disabled={!isComplete}
                onClick={() => void shareResults()}
                type="button"
              >
                <Share2 aria-hidden="true" size={16} />
                Share split
              </button>
              <button
                aria-label={didCopy ? "Copied results" : "Copy results"}
                className="button button-copy"
                disabled={!isComplete}
                onClick={() => void copyResults()}
                type="button"
              >
                {didCopy ? (
                  <Check aria-hidden="true" size={16} />
                ) : (
                  <Copy aria-hidden="true" size={16} />
                )}
              </button>
            </div>
            {shareError && (
              <div className="share-error-wrap" role="alert">
                <p className="share-error">{shareError}</p>
                <textarea
                  aria-label="Shareable bill split text"
                  className="share-fallback"
                  onFocus={(event) => event.currentTarget.select()}
                  readOnly
                  rows={4}
                  value={shareText}
                />
              </div>
            )}
          </aside>
        </div>

        <section aria-labelledby="results-heading" className="results-section">
          <div className="results-heading">
            <div>
              <h2 id="results-heading">The final split</h2>
              <p>
                {isComplete
                  ? "A clear breakdown, ready for the group chat."
                  : "Finish assigning the receipt to unlock a shareable total."}
              </p>
            </div>
            {isComplete && (
              <span className="ready-badge">
                <CheckCircle2 aria-hidden="true" size={15} />
                Ready to share
              </span>
            )}
          </div>
          <div className="results-table-wrap">
            <table className="results-table">
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Items</th>
                  <th scope="col">Discount</th>
                  <th scope="col">Service</th>
                  <th scope="col">Owes</th>
                </tr>
              </thead>
              <tbody>
                {diners.length === 0 ? (
                  <tr>
                    <td className="table-empty" colSpan={5}>
                      Add people at the table to see their totals.
                    </td>
                  </tr>
                ) : (
                  diners.map((diner) => {
                    const total = summary.dinerTotals[diner.id];
                    return (
                      <tr key={diner.id}>
                        <th scope="row">{diner.name || "Unnamed"}</th>
                        <td>{formatMoney(total.subtotalCents)}</td>
                        <td className="discount-cell">
                          −{formatMoney(total.discountCents)}
                        </td>
                        <td>{formatMoney(total.serviceCents)}</td>
                        <td className="owes-cell">
                          {formatMoney(total.totalCents)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {diners.length > 0 && (
                <tfoot>
                  <tr>
                    <th scope="row">Group total</th>
                    <td>{formatMoney(summary.receiptCents - summary.outstandingCents)}</td>
                    <td className="discount-cell">
                      −{formatMoney(summary.discountCents)}
                    </td>
                    <td>{formatMoney(summary.serviceCents)}</td>
                    <td className="owes-cell">
                      {formatMoney(
                        Object.values(summary.dinerTotals).reduce(
                          (sum, total) => sum + total.totalCents,
                          0,
                        ),
                      )}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <div className="results-foot">
            <span>
              {summary.outstandingPortions > 0
                ? `${formatMoney(summary.outstandingCents)} remains unassigned.`
                : "Shared extras are distributed evenly among diners."}
            </span>
            <span>Amounts shown in USD</span>
          </div>
        </section>
        <footer className="page-footer">
          <span>Made for good dinners and clear math.</span>
          <span>
            Receipt images stay on your device
            <span className="footer-dot">·</span>
            Review OCR before settling
          </span>
        </footer>
      </main>
    </div>
  );
}

export default App;
