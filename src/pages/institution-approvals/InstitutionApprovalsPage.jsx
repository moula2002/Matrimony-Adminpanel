import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, RefreshCw, X } from "lucide-react";
import { apiFetch, getAuthHeaders, submitApproval } from "../../utils/api";
import { BulkApprovalControls, useBulkApproval } from "../../components/BulkApprovalControls";

const endpoint = "/admin/institution-approvals";
const requestId = (item) => item.request._id;
const submitReview = ({ userId, request }, status) => submitApproval(`${endpoint}/${userId}/${request._id}`, { status });
const requestDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export default function InstitutionApprovalsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState(null);
  const [error, setError] = useState("");

  const loadRequests = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch(endpoint, { headers: getAuthHeaders(), signal });
      if (!response.ok) throw new Error("Failed to load institution change requests.");
      setRequests(await response.json());
      return true;
    } catch (error) {
      if (!signal?.aborted) setError(error.message);
      return false;
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadRequests(controller.signal);
    return () => controller.abort();
  }, [loadRequests]);

  const bulk = useBulkApproval({
    items: requests,
    getId: requestId,
    updateItem: submitReview,
    refresh: loadRequests,
    disabled: loading || reviewingId !== null,
  });

  const review = async (item, status) => {
    const { request } = item;
    setReviewingId(request._id);
    setError("");
    try {
      await submitReview(item, status);
      setRequests((current) => current.filter((item) => item.request._id !== request._id));
    } catch (error) {
      if (error.status === 409) {
        if (await loadRequests()) {
          setError("This request is no longer pending. The list has been refreshed.");
        }
      } else {
        setError(error.message);
      }
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Institution Approvals</h1>
        <button
          type="button"
          onClick={() => loadRequests()}
          disabled={loading || reviewingId !== null || bulk.busy}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <BulkApprovalControls bulk={bulk} itemLabel="institution changes" />

      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      )}
      {loading ? (
        <div role="status" className="flex items-center justify-center gap-3 py-20 text-sm text-slate-600">
          <Loader2 className="h-6 w-6 animate-spin text-purple-500" /> Loading requests…
        </div>
      ) : requests.length === 0 ? (
        !error && <p className="py-10 text-center text-sm text-slate-500">No pending school or college name changes.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {requests.map((item) => (
            <article key={item.request._id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <header className="border-b border-slate-100 bg-slate-50/50 p-4">
                <div className="flex items-start gap-2">
                  <input {...bulk.checkbox(item, `Select institution change for ${item.name || item.userId}`)} />
                  <h2 className="break-words font-semibold text-slate-900">{item.name || "Unnamed user"}</h2>
                </div>
                <p className="break-words text-xs text-slate-500">{item.uid || item.userId}</p>
                {item.email && <p className="break-words text-xs text-slate-500">{item.email}</p>}
                {item.phone && <p className="text-xs text-slate-500">{item.phone}</p>}
              </header>
              <dl className="flex-1 space-y-3 p-4 text-sm">
                <div>
                  <dt className="text-slate-500">Existing institution</dt>
                  <dd className="break-words font-medium text-slate-900">{item.request.existingName?.trim() || "Not specified"}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Requested institution</dt>
                  <dd className="break-words font-medium text-slate-900">{item.request.requestedName || "Remove institution name"}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Requested on</dt>
                  <dd className="text-slate-900">
                    <time dateTime={item.request.requestedAt}>{requestDate.format(new Date(item.request.requestedAt))}</time>
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 bg-slate-50/50 p-4">
                <button
                  type="button"
                  onClick={() => review(item, "rejected")}
                  disabled={reviewingId !== null || bulk.busy}
                  className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  <X className="h-4 w-4" /> Reject
                </button>
                <button
                  type="button"
                  onClick={() => review(item, "approved")}
                  disabled={reviewingId !== null || bulk.busy}
                  className="flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" /> Approve
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
