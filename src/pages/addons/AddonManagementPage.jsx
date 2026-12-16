import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Edit, Gift, Plus, Search, Sparkles, Users2, XCircle } from "lucide-react";
import { apiFetch, getAuthHeaders } from "../../utils/api";

const endpoint = "/admin/addons";
const types = { highlight: "Highlight Profile", contacts: "See More Contacts", upgrade: "Plan Upgrade" };
const statuses = ["active", "inactive", "used", "expired", "revoked", "pending", "rejected", "success"];
const emptyForm = { name: "", type: "highlight", price: "", durationDays: "", contacts: "", enabled: false };
const formatDate = (value) => value ? new Date(value).toLocaleString() : "—";
const memberName = (user) => user?.profile?.name || [user?.profile?.firstName, user?.profile?.lastName].filter(Boolean).join(" ") || user?.email || user?.phone || "Unknown member";

async function request(path, method = "GET", body) {
  const response = await apiFetch(endpoint + path, {
    method,
    headers: getAuthHeaders(),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "The add-on request failed.");
  return result;
}

export default function AddonManagementPage() {
  const [tab, setTab] = useState("catalog");
  const [catalog, setCatalog] = useState([]);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [members, setMembers] = useState([]);
  const [memberId, setMemberId] = useState("");
  const [planId, setPlanId] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [plans, grants] = await Promise.all([request(""), request("/grants")]);
      setCatalog(plans.data);
      setHistory(grants.data);
    } catch (error) {
      setFeedback({ error: true, text: error.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const clearForm = () => { setEditingId(null); setForm(emptyForm); };
  const edit = (plan) => {
    setEditingId(plan._id);
    setForm({
      name: plan.name, type: plan.addonType, price: String(plan.price ?? ""),
      durationDays: String(plan.durationDays || ""), contacts: String(plan.addonContacts ?? ""), enabled: plan.isActive,
    });
  };

  async function save(event) {
    event.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await request(editingId ? `/${editingId}` : "", editingId ? "PUT" : "POST", {
        ...form, price: Number(form.price), durationDays: Number(form.durationDays), contacts: Number(form.contacts),
      });
      clearForm();
      setFeedback({ text: "Add-on saved." });
      await reload();
    } catch (error) {
      setFeedback({ error: true, text: error.message });
    } finally {
      setBusy(false);
    }
  }

  async function findMembers(event) {
    event.preventDefault();
    setFeedback(null);
    setMemberId("");
    try {
      const result = await request(`/members?search=${encodeURIComponent(memberSearch.trim())}`);
      setMembers(result.data);
      if (result.data.length === 0) setFeedback({ text: "No paid members match that search." });
    } catch (error) {
      setMembers([]);
      setFeedback({ error: true, text: error.message });
    }
  }

  async function applyDecision(event) {
    event.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      if (confirmation.grant) {
        await request(`/grants/${confirmation.grant.user._id}/${confirmation.grant._id}/revoke`, "PATCH", { reason });
        setFeedback({ text: "Add-on revoked." });
      } else {
        await request("/grants", "POST", { planId, userId: memberId });
        setFeedback({ text: "Add-on granted." });
      }
      setConfirmation(null);
      setReason("");
      await reload();
    } catch (error) {
      setFeedback({ error: true, text: error.message });
    } finally {
      setBusy(false);
    }
  }

  const visible = history.filter((entry) => {
    const query = search.trim().toLowerCase();
    return (!typeFilter || entry.type === typeFilter) && (!statusFilter || entry.status === statusFilter)
      && (!query || [memberName(entry.user), entry.user?.uid, entry.user?.email, entry.user?.phone]
        .some((value) => value?.toLowerCase().includes(query)));
  });
  const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
  const button = "rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50";

  return (
    <div className="space-y-6 pb-12">
      <h1 className="flex items-center gap-3 text-3xl font-bold text-slate-900"><Gift className="h-7 w-7 text-purple-600" /> Add-on Management</h1>
      <div className="flex gap-2">
        {[["catalog", "Catalog"], ["history", "Member add-ons & history"]].map(([value, label]) => (
          <button key={value} type="button" onClick={() => setTab(value)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === value ? "bg-purple-600 text-white" : "border border-slate-200 bg-white text-slate-700"}`}>{label}</button>
        ))}
      </div>
      {feedback && <p role={feedback.error ? "alert" : "status"} className={`rounded-xl border p-3 text-sm ${feedback.error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}>{feedback.text}</p>}
      {loading && <p role="status" className="text-sm text-slate-500">Loading add-ons…</p>}

      {tab === "catalog" ? (
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="grid auto-rows-max gap-6 sm:grid-cols-2 lg:col-span-2">
            {catalog.map((plan) => (
              <article key={plan._id} className={`flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-200 p-6 transition-all duration-300 hover:border-slate-400 ${plan.isActive ? "" : "opacity-60"}`}>
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900">{plan.name}</h2>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${plan.isActive
                      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                      : "border-slate-400 bg-slate-300 text-slate-600"}`}>
                      {plan.isActive ? "Active" : "Disabled"}
                    </span>
                  </div>
                  {plan.addonType !== "upgrade" && (
                    <div className="mt-4 flex items-baseline gap-1 text-slate-900">
                      <span className="text-3xl font-extrabold">₹{plan.price?.toLocaleString("en-IN")}</span>
                      {plan.addonType === "highlight" && <span className="text-xs font-medium text-slate-600">/ {plan.durationDays} days</span>}
                    </div>
                  )}
                  <div className="mt-6 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2 text-xs">
                      <span className="flex items-center gap-1.5 text-slate-600"><Sparkles className="h-3.5 w-3.5 text-purple-500" /> Add-on type</span>
                      <span className="font-bold text-slate-900">{types[plan.addonType]}</span>
                    </div>
                    {plan.addonType === "contacts" && (
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2 text-xs">
                        <span className="flex items-center gap-1.5 text-slate-600"><Users2 className="h-3.5 w-3.5 text-blue-400" /> Additional contacts</span>
                        <span className="font-bold text-slate-900">{plan.addonContacts ?? 0}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-slate-600"><Clock className="h-3.5 w-3.5 text-amber-400" /> Available for purchase</span>
                      {plan.isActive
                        ? <CheckCircle2 aria-label="Available" className="h-4 w-4 text-emerald-400" />
                        : <XCircle aria-label="Unavailable" className="h-4 w-4 text-slate-500" />}
                    </div>
                  </div>
                </div>
                <div className="mt-8 flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={() => edit(plan)}
                    disabled={busy || editingId === plan._id}
                    aria-current={editingId === plan._id ? "true" : undefined}
                    className={`flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${editingId === plan._id
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-200 hover:text-slate-900"}`}
                  >
                    <Edit className="h-3.5 w-3.5" />
                    {editingId === plan._id ? "Editing" : "Edit"}
                  </button>
                </div>
              </article>
            ))}
            {!loading && !catalog.length && <p className="text-sm text-slate-500">No add-ons configured.</p>}
          </div>
          <form onSubmit={save} className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-bold text-slate-900"><Plus className="h-4 w-4 text-purple-600" />{editingId ? "Edit add-on" : "Create add-on"}</h2>
            <label className="block text-sm text-slate-700">Name<input required value={form.name} onChange={(e) => setField("name", e.target.value)} className={input} /></label>
            <label className="block text-sm text-slate-700">Type<select value={form.type} disabled={Boolean(editingId)} onChange={(e) => setField("type", e.target.value)} className={input}>
              {Object.entries(types).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
            </select></label>
            {form.type === "upgrade" ? (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Plan Upgrade can be saved as a draft. Pricing and subscription rules need confirmation before activation.</p>
            ) : (
              <>
                <label className="block text-sm text-slate-700">Price (INR)<input type="number" required min="0.01" step="0.01" value={form.price} onChange={(e) => setField("price", e.target.value)} className={input} /></label>
                {form.type === "highlight" ? (
                  <label className="block text-sm text-slate-700">Duration (days)<input type="number" required min="1" value={form.durationDays} onChange={(e) => setField("durationDays", e.target.value)} className={input} /></label>
                ) : (
                  <label className="block text-sm text-slate-700">Additional contacts<input type="number" required min="1" value={form.contacts} onChange={(e) => setField("contacts", e.target.value)} className={input} /></label>
                )}
                <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-300 bg-slate-200/80 p-3 text-xs text-slate-700">
                  <input type="checkbox" checked={form.enabled} onChange={(e) => setField("enabled", e.target.checked)} className="h-4 w-4 rounded border-slate-400 accent-purple-500" />
                  Enable this add-on for purchase
                </label>
              </>
            )}
            <div className="flex justify-end gap-2">
              {editingId && <button type="button" disabled={busy} onClick={clearForm} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>}
              <button type="submit" disabled={busy} className={button}>Save add-on</button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="font-bold text-slate-900">Grant an add-on</h2>
            <form onSubmit={findMembers} className="flex gap-2">
              <input aria-label="Search paid members" placeholder="Name, email, phone, or member ID" required value={memberSearch} onChange={(e) => setMemberSearch(e.target.value)} className={input} />
              <button type="submit" className={button} aria-label="Find paid members"><Search className="h-4 w-4" /></button>
            </form>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <select aria-label="Paid member" value={memberId} onChange={(e) => setMemberId(e.target.value)} className={input}>
                <option value="">Select paid member</option>
                {members.map((member) => <option key={member._id} value={member._id}>{memberName(member)} · {member.uid || member.email || member.phone}</option>)}
              </select>
              <select aria-label="Add-on to grant" value={planId} onChange={(e) => setPlanId(e.target.value)} className={input}>
                <option value="">Select enabled add-on</option>
                {catalog.filter((plan) => plan.isActive).map((plan) => <option key={plan._id} value={plan._id}>{plan.name}</option>)}
              </select>
              <button type="button" disabled={busy || !memberId || !planId} className={button} onClick={() => setConfirmation({})}>Grant add-on</button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <input aria-label="Search add-on history" placeholder="Search members" value={search} onChange={(e) => setSearch(e.target.value)} className={input} />
            <select aria-label="Filter by add-on type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={input}><option value="">All types</option>{Object.entries(types).map(([type, label]) => <option key={type} value={type}>{label}</option>)}</select>
            <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={input}><option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status}</option>)}</select>
          </div>
          <div className="overflow-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-100 text-xs font-semibold text-slate-600"><tr>{["Member", "Add-on", "Status", "Payment", "Activated", "Expires", "Remaining", "History / action"].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-200">
                {visible.map((entry) => (
                  <tr key={entry._id}>
                    <td className="p-3"><div className="font-medium">{memberName(entry.user)}</div><span className="text-xs text-slate-500">{entry.user?.uid ?? entry.user?.email ?? "—"}</span></td>
                    <td className="p-3">{entry.name}</td><td className="p-3 capitalize">{entry.status}</td><td className="p-3 capitalize">{entry.paymentStatus}</td>
                    <td className="p-3">{formatDate(entry.activatedAt)}</td><td className="p-3">{formatDate(entry.expiresAt)}</td>
                    <td className="p-3">{entry.remainingContacts == null ? "—" : entry.status === "revoked" ? `${entry.remainingContacts} unused at revocation` : `${entry.remainingContacts} of ${entry.contacts}`}</td>
                    <td className="p-3">
                      {entry.revokedAt && <span>Revoked {formatDate(entry.revokedAt)}{entry.revocationReason ? ` · ${entry.revocationReason}` : ""}</span>}
                      {entry.rejectionReason && <span>{entry.rejectionReason}</span>}
                      {entry.createdAt && !entry.activatedAt && <span>Submitted {formatDate(entry.createdAt)}</span>}
                      {entry.activatedAt && entry.user && ["active", "inactive", "used"].includes(entry.status) && (
                        <button type="button" disabled={busy} onClick={() => { setReason(""); setConfirmation({ grant: entry }); }} className="rounded-lg border border-red-200 px-3 py-1 text-sm font-semibold text-red-600">Revoke</button>
                      )}
                    </td>
                  </tr>
                ))}
                {!visible.length && <tr><td colSpan={8} className="p-6 text-center text-slate-500">No add-on records match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {confirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true" aria-label={confirmation.grant ? "Confirm revocation" : "Confirm assignment"}>
          <form onSubmit={applyDecision} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">{confirmation.grant ? `Revoke ${confirmation.grant.name}?` : `Grant ${catalog.find((plan) => plan._id === planId)?.name} to ${memberName(members.find((member) => member._id === memberId))}?`}</h2>
            {confirmation.grant && <label className="block text-sm text-slate-700">Reason<textarea required value={reason} onChange={(e) => setReason(e.target.value)} className={input} /></label>}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setConfirmation(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
              <button type="submit" disabled={busy} className={button}>{busy ? "Saving…" : confirmation.grant ? "Revoke add-on" : "Confirm grant"}</button>
            </div>
            {feedback?.error && <p role="alert" className="text-sm text-red-700">{feedback.text}</p>}
          </form>
        </div>
      )}
    </div>
  );
}
