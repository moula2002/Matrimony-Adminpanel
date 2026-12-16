import { useEffect, useId, useRef, useState } from "react";
import { Check, X } from "lucide-react";

const itemId = (item) => item._id;
const checkboxClass = "h-4 w-4 rounded accent-purple-600 disabled:opacity-50";

export function useBulkApproval({ items, getId = itemId, updateItem, refresh, disabled = false }) {
  const [selection, setSelection] = useState(new Set());
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const selected = items.filter((item) => selection.has(getId(item)));
  const allSelected = items.length > 0 && selected.length === items.length;

  function checkbox(item, label) {
    const id = getId(item);
    return {
      type: "checkbox",
      "aria-label": label,
      className: checkboxClass,
      checked: selection.has(id),
      disabled: disabled || busy,
      onClick: (event) => event.stopPropagation(),
      onChange: (event) => {
        const { checked } = event.target;
        setSelection((current) => {
          const next = new Set(current);
          if (checked) next.add(id);
          else next.delete(id);
          return next;
        });
      },
    };
  }

  async function confirm(reason) {
    if (!action || busy) return;
    const { items: batch, status } = action;
    setBusy(true);
    setAction(null);
    setMessage(null);
    const failed = new Set();
    let firstError;

    // Some endpoints update the same user for multiple selected records.
    // Finish each request before starting the next one.
    for (const item of batch) {
      try {
        await updateItem(item, status, reason);
      } catch (error) {
        failed.add(getId(item));
        firstError ??= error.message;
      }
    }

    let refreshed = false;
    try {
      refreshed = await refresh();
    } catch {
      // The action results are still available if refreshing the list fails.
    } finally {
      setSelection(failed);
      const updated = batch.length - failed.size;
      const result = `${updated} of ${batch.length} ${status === "approved" ? "accepted" : "rejected"}.`;
      const failure = failed.size ? ` ${failed.size} failed.${firstError ? ` ${firstError}` : ""}` : "";
      const refreshFailure = refreshed === false ? " The list could not be refreshed." : "";
      setMessage({ error: Boolean(failed.size || refreshFailure), text: result + failure + refreshFailure });
      setBusy(false);
    }
  }

  return {
    checkbox,
    busy,
    message,
    action,
    confirm,
    count: selected.length,
    available: items.length,
    disabled: disabled || busy,
    allSelected,
    clear: () => setSelection(new Set()),
    toggleAll: () => setSelection(allSelected ? new Set() : new Set(items.map(getId))),
    open: (status) => setAction({ status, items: selected }),
    cancel: () => setAction(null),
  };
}

export function BulkApprovalControls({ bulk, itemLabel, rejectionReason, rejectNote, acceptNote }) {
  const selectAll = useRef(null);
  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = bulk.count > 0 && !bulk.allSelected;
  }, [bulk.count, bulk.allSelected]);

  return (
    <>
      {(bulk.available > 0 || bulk.busy) && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm">
          <label className="flex items-center gap-2 font-medium text-slate-700">
            <input ref={selectAll} type="checkbox" className={checkboxClass} checked={bulk.allSelected} disabled={bulk.disabled} onChange={bulk.toggleAll} />
            Select All
          </label>
          <span role="status" className="text-slate-500">{bulk.busy ? "Applying bulk action…" : `${bulk.count} selected`}</span>
          {bulk.count > 1 && (
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              <button type="button" onClick={() => bulk.open("approved")} disabled={bulk.disabled} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                <Check className="h-4 w-4" /> Accept All
              </button>
              <button type="button" onClick={() => bulk.open("rejected")} disabled={bulk.disabled} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50">
                <X className="h-4 w-4" /> Reject All
              </button>
            </div>
          )}
        </div>
      )}
      {bulk.message && (
        <p role={bulk.message.error ? "alert" : "status"} className={`mb-4 rounded-xl border p-3 text-sm ${bulk.message.error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
          {bulk.message.text}
        </p>
      )}
      {bulk.action && <BulkApprovalConfirmation bulk={bulk} itemLabel={itemLabel} rejectionReason={rejectionReason} rejectNote={rejectNote} acceptNote={acceptNote} />}
    </>
  );
}

function BulkApprovalConfirmation({ bulk, itemLabel, rejectionReason, rejectNote, acceptNote }) {
  const dialog = useRef(null);
  const titleId = useId();
  const rejecting = bulk.action.status === "rejected";
  const verb = rejecting ? "Reject" : "Accept";
  const [reason, setReason] = useState(rejectionReason?.defaultValue ?? "");
  const note = rejecting ? rejectNote : acceptNote;

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={bulk.cancel} className="m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl backdrop:bg-slate-900/50">
      <form onSubmit={(event) => { event.preventDefault(); bulk.confirm(reason.trim()); }}>
        <h2 id={titleId} className="text-lg font-bold text-slate-900">{verb} {bulk.action.items.length} selected {itemLabel}?</h2>
        {note && <p className="mt-2 text-sm text-slate-600">{note}</p>}
        {rejecting && rejectionReason && (
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {rejectionReason.label}
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 p-2" />
          </label>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button autoFocus type="button" onClick={bulk.cancel} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="submit" className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${rejecting ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"}`}>{verb} All</button>
        </div>
      </form>
    </dialog>
  );
}
