import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle, Heart, Save } from "lucide-react";
import { apiFetch, getAuthHeaders } from "../../utils/api";

export default function InterestRequestsPage() {
  const [limit, setLimit] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadLimit() {
      try {
        const response = await apiFetch("/admin/settings", {
          headers: getAuthHeaders(),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Failed to load the interest limit.");
        const { data } = await response.json();
        setLimit(String(data.freeInterestLimit ?? 15));
      } catch (error) {
        if (!controller.signal.aborted) setMessage({ type: "error", text: error.message });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadLimit();
    return () => controller.abort();
  }, []);

  async function saveLimit(event) {
    event.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const response = await apiFetch("/admin/settings", {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({ freeInterestLimit: Number(limit) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to update the interest limit.");
      setLimit(String(data.data.freeInterestLimit));
      setMessage({ type: "success", text: "Free member interest limit updated." });
    } catch (error) {
      setMessage({ type: "error", text: error.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <h1 className="text-2xl font-bold text-slate-900">Free Member Settings</h1>
      {message && (
        <div
          role={message.type === "error" ? "alert" : "status"}
          className={`flex items-center gap-2 rounded-xl border p-4 text-sm font-medium ${
            message.type === "error"
              ? "border-red-200 bg-red-50 text-red-600"
              : "border-emerald-200 bg-emerald-50 text-emerald-600"
          }`}
        >
          {message.type === "error" ? <AlertCircle className="h-5 w-5" /> : <CheckCircle className="h-5 w-5" />}
          {message.text}
        </div>
      )}
      <section className="max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-6 py-4">
          <div className="rounded-lg bg-purple-100 p-2 text-purple-600"><Heart className="h-5 w-5" /></div>
          <h2 className="text-base font-semibold text-slate-900">Interest Request Limit</h2>
        </header>
        <form onSubmit={saveLimit} className="space-y-4 p-6">
          <div>
            <label htmlFor="free-interest-limit" className="mb-1 block text-sm font-medium text-slate-700">Free member limit</label>
            <input
              id="free-interest-limit"
              type="number"
              min="0"
              step="1"
              required
              value={limit}
              disabled={loading || saving}
              onChange={(event) => setLimit(event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-2 outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500"
            />
            <p className="mt-1 text-xs text-slate-500">Accepted requests are excluded. Paid members can send unlimited requests.</p>
          </div>
          <button
            type="submit"
            disabled={loading || saving || limit === ""}
            className="flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save interest limit"}
          </button>
        </form>
      </section>
    </div>
  );
}
