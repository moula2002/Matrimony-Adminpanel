import { useEffect, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  Edit,
  Loader2,
  Clock,
  Sparkles,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Video,
  LifeBuoy,
  Users2,
  Heart
} from "lucide-react";

import { apiFetch, getAuthHeaders } from "../../utils/api";

const plansEndpoint = "/admin/plans";
const newPlan = {
  name: "",
  price: "",
  durationDays: "",
  matchesPerDay: "10",
  viewProfilesPerDay: "10",
  directMessaging: false,
  videoCalling: false,
  voiceCalling: false,
  managedByUs: false,
  isActive: true,
};

function planFormValues(plan) {
  return {
    name: plan.name ?? newPlan.name,
    price: String(plan.price ?? newPlan.price),
    durationDays: String(plan.durationDays ?? newPlan.durationDays),
    matchesPerDay: String(plan.matchesPerDay ?? newPlan.matchesPerDay),
    viewProfilesPerDay: String(plan.viewProfilesPerDay ?? newPlan.viewProfilesPerDay),
    directMessaging: plan.directMessaging ?? newPlan.directMessaging,
    videoCalling: plan.videoCalling ?? newPlan.videoCalling,
    voiceCalling: plan.voiceCalling ?? newPlan.voiceCalling,
    managedByUs: plan.managedByUs ?? newPlan.managedByUs,
    isActive: plan.isActive ?? newPlan.isActive,
  };
}

async function readPlans(signal) {
  const response = await apiFetch(plansEndpoint, {
    headers: getAuthHeaders(),
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Failed to load subscription plans.");
  return response.json();
}

async function savePlan(id, data) {
  const response = await apiFetch(id ? plansEndpoint + "/" + id : plansEndpoint, {
    method: id ? "PUT" : "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || "Failed to save the subscription plan.");
  }
  return response.json();
}

export default function SubscriptionsPage() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(newPlan);
  const [editTarget, setEditTarget] = useState(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);
  const [inlinePrice, setInlinePrice] = useState("");
  const [notification, setNotification] = useState(null);
  const editRequest = useRef(null);

  const editingId = editTarget?.mode === "plan" ? editTarget.id : null;
  const inlineEditingId = editTarget?.mode === "price" ? editTarget.id : null;

  useEffect(() => {
    const controller = new AbortController();
    readPlans(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setPlans(data.filter((plan) => !plan.addonType));
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message || "An error occurred");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      editRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!notification) return;
    const timeout = setTimeout(() => setNotification(null), 4000);
    return () => clearTimeout(timeout);
  }, [notification]);

  const updateField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const handleCancel = () => {
    editRequest.current?.abort();
    setEditTarget(null);
    setLoadingEdit(false);
    setEditError("");
    setForm(newPlan);
    setInlinePrice("");
  };

  const handleEditClick = async (plan, mode) => {
    handleCancel();
    const controller = new AbortController();
    editRequest.current = controller;
    setEditTarget({ id: plan._id, name: plan.name, mode });
    setLoadingEdit(true);

    try {
      const latest = (await readPlans(controller.signal)).find((item) => item._id === plan._id);
      if (controller.signal.aborted) return;
      if (!latest) throw new Error("This plan no longer exists.");
      setEditTarget({ id: latest._id, name: latest.name, mode });
      if (mode === "price") setInlinePrice(String(latest.price ?? ""));
      else setForm(planFormValues(latest));
    } catch (err) {
      if (!controller.signal.aborted) setEditError(err.message);
    } finally {
      if (!controller.signal.aborted) setLoadingEdit(false);
    }
  };

  const persistPlan = async (id, data) => {
    const updating = Boolean(id);
    setSaving(true);
    try {
      const saved = await savePlan(id, data);
      setPlans((current) => [...current.filter((plan) => plan._id !== saved._id), saved]
        .sort((first, second) => first.price - second.price));
      handleCancel();
      setNotification({ text: updating ? "Plan updated successfully." : "Plan created successfully." });
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleInlineSubmit = async (event) => {
    event.preventDefault();
    if (saving || loadingEdit || editError || !inlineEditingId) return;
    await persistPlan(inlineEditingId, { price: Number(inlinePrice) });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || loadingEdit || editError || inlineEditingId) return;
    await persistPlan(editingId, {
      ...form,
      price: Number(form.price),
      durationDays: Number(form.durationDays),
      matchesPerDay: Number(form.matchesPerDay),
      viewProfilesPerDay: Number(form.viewProfilesPerDay),
    });
  };

  const deletePlan = async (id) => {
    if (!confirm("Are you sure you want to delete this subscription plan?")) {
      return;
    }

    try {
      const res = await apiFetch(`${plansEndpoint}/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (!res.ok) {
        throw new Error("Failed to delete plan");
      }

      setPlans((current) => current.filter((plan) => plan._id !== id));
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <>
      {notification && (
        <div role="status" className="fixed top-6 right-6 z-[100] flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span className="text-sm font-medium">{notification.text}</span>
        </div>
      )}
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Subscription Tiers (INR)</h1>
        <p className="text-sm text-slate-600">Configure client premium billing levels and feature limits</p>
      </div>

      {loading ? (
        <div className="flex h-[50vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-10 w-10 text-purple-500 animate-spin" />
            <span className="text-slate-600 text-sm font-medium">Loading subscription tiers...</span>
          </div>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/20 p-6 text-red-400 text-sm">
          {error}
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-3">
          {/* Plans List */}
          <div className="lg:col-span-2 space-y-10">

            {/* Regular Subscription Models */}
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-purple-500" />
                Active Pricing Models
              </h2>
              {plans.filter(p => p.durationDays > 0).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-12 text-center text-slate-500">
                  No subscription models configured. Create one using the form.
                </div>
              ) : (
                <div className="grid gap-6 sm:grid-cols-2">
                  {plans.filter(p => p.durationDays > 0).map((plan) => (
                    <div
                      key={plan._id}
                      className={`relative rounded-2xl bg-slate-200 border p-6 flex flex-col justify-between transition-all duration-300 hover:border-slate-400 ${plan.isActive ? "border-slate-200" : "border-slate-200 opacity-60"
                        }`}
                    >
                      <div>
                        <div className="flex items-start justify-between">
                          <h3 className="font-extrabold text-lg text-slate-900">{plan.name}</h3>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${plan.isActive
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                            : "bg-slate-300 text-slate-600 border border-slate-400"
                            }`}>
                            {plan.isActive ? "Active" : "Disabled"}
                          </span>
                        </div>

                        {/* Price & Duration */}
                        <div className="mt-4 flex items-baseline gap-1 text-slate-900">
                          <span className="text-3xl font-extrabold">₹{plan.price.toLocaleString("en-IN")}</span>
                          <span className="text-xs text-slate-600 font-medium">/ {plan.durationDays} days</span>
                        </div>

                        {/* Features */}
                        <div className="mt-6 space-y-3">
                          <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
                            <span className="text-slate-600 flex items-center gap-1.5">
                              <Heart className="h-3.5 w-3.5 text-purple-500" /> Matches:
                            </span>
                            <span className="font-bold text-slate-900">
                              {plan.matchesPerDay >= 9999 ? "Unlimited" : plan.matchesPerDay ?? newPlan.matchesPerDay}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
                            <span className="text-slate-600 flex items-center gap-1.5">
                              <Users2 className="h-3.5 w-3.5 text-blue-400" /> Contacts:
                            </span>
                            <span className="font-bold text-slate-900">
                              {plan.viewProfilesPerDay >= 9999 ? "Unlimited" : plan.viewProfilesPerDay}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
                            <span className="text-slate-600 flex items-center gap-1.5">
                              <MessageSquare className="h-3.5 w-3.5 text-emerald-400" /> Direct Messaging:
                            </span>
                            {plan.directMessaging ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <XCircle className="h-4 w-4 text-slate-500" />
                            )}
                          </div>

                          <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
                            <span className="text-slate-600 flex items-center gap-1.5">
                              <Video className="h-3.5 w-3.5 text-purple-400" /> Video Calling:
                            </span>
                            {plan.videoCalling ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <XCircle className="h-4 w-4 text-slate-500" />
                            )}
                          </div>

                          <div className="flex items-center justify-between text-xs border-b border-slate-200 pb-2">
                            <div className="flex items-center gap-2 text-slate-700">
                              <LifeBuoy className="h-3.5 w-3.5 text-amber-400" /> Voice Calls:
                            </div>
                            {plan.voiceCalling ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <XCircle className="h-4 w-4 text-slate-500" />
                            )}
                          </div>

                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2 text-slate-700">
                              <Sparkles className="h-3.5 w-3.5 text-pink-400" /> Managed by Us:
                            </div>
                            {plan.managedByUs ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            ) : (
                              <XCircle className="h-4 w-4 text-slate-500" />
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-8 pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleEditClick(plan, "plan")}
                          disabled={saving || (editingId === plan._id && !editError)}
                          aria-current={editingId === plan._id ? "true" : undefined}
                          className={`flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${editingId === plan._id
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-200 hover:text-slate-900"
                            }`}
                        >
                          <Edit className="h-3.5 w-3.5" />
                          {editingId === plan._id ? "Editing" : "Edit"}
                        </button>
                        <button
                          onClick={() => deletePlan(plan._id)}
                          disabled={saving}
                          className="flex items-center gap-1 text-xs font-semibold rounded-lg bg-red-500/10 border border-red-500/20 px-3 py-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/25 transition-all"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add-ons / Single Purchase Models */}
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Plus className="h-5 w-5 text-purple-500" />
                Add-ons & Replenishments
              </h2>
              {plans.filter(p => p.durationDays === 0).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-12 text-center text-slate-500">
                  No add-on models configured.
                </div>
              ) : (
                <div className="grid gap-6 sm:grid-cols-2">
                  {plans.filter(p => p.durationDays === 0).map((plan) => (
                    <div
                      key={plan._id}
                      className={`relative rounded-2xl bg-slate-200 border p-6 flex flex-col justify-between transition-all duration-300 hover:border-slate-400 ${plan.isActive ? "border-slate-200" : "border-slate-200 opacity-60"
                        }`}
                    >
                      <div>
                        <div className="flex items-start justify-between">
                          <h3 className="font-extrabold text-lg text-slate-900">{plan.name}</h3>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${plan.isActive
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                            : "bg-slate-300 text-slate-600 border border-slate-400"
                            }`}>
                            {plan.isActive ? "Active" : "Disabled"}
                          </span>
                        </div>

                        {/* Price */}
                        <div className="mt-4 flex items-baseline gap-1 text-slate-900">
                          {inlineEditingId === plan._id ? (
                            <form onSubmit={handleInlineSubmit} className="mt-2 space-y-2">
                              <p className="text-sm font-semibold text-slate-900">Editing: {editTarget.name}</p>
                              {loadingEdit && <p role="status" className="text-xs text-slate-600">Loading saved price…</p>}
                              {editError && <p role="alert" className="text-xs text-red-700">{editError}</p>}
                              <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xl font-bold">₹</span>
                              <input
                                type="number"
                                value={inlinePrice}
                                onChange={(e) => setInlinePrice(e.target.value)}
                                aria-label="Plan price"
                                disabled={saving || loadingEdit || Boolean(editError)}
                                className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-lg font-bold"
                                autoFocus
                                required
                              />
                              <button
                                type="submit"
                                disabled={saving || loadingEdit || Boolean(editError)}
                                className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                              >
                                {saving ? "Saving…" : "Save"}
                              </button>
                              <button
                                type="button"
                                onClick={handleCancel}
                                disabled={saving}
                                className="rounded-lg bg-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-400"
                              >
                                Cancel Editing
                              </button>
                              </div>
                            </form>
                          ) : (
                            <>
                              <span className="text-3xl font-extrabold">₹{plan.price.toLocaleString("en-IN")}</span>
                              <span className="text-xs text-slate-600 font-medium">/ One-time</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-8 pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleEditClick(plan, "price")}
                          disabled={saving || (inlineEditingId === plan._id && !editError)}
                          aria-current={inlineEditingId === plan._id ? "true" : undefined}
                          className={`flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${inlineEditingId === plan._id
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-200 hover:text-slate-900"
                            }`}
                        >
                          <Edit className="h-3.5 w-3.5" />
                          {inlineEditingId === plan._id ? "Editing" : "Edit Price"}
                        </button>
                        <button
                          onClick={() => deletePlan(plan._id)}
                          disabled={saving}
                          className="flex items-center gap-1 text-xs font-semibold rounded-lg bg-red-500/10 border border-red-500/20 px-3 py-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/25 transition-all"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* Form */}
          <div className="rounded-2xl bg-slate-200/70 border border-slate-200 p-6 h-fit space-y-6">
            <div>
              <h3 className="font-bold text-lg text-slate-900">
                {editingId ? `Editing: ${editTarget.name}` : "Create Pricing Plan"}
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Configure detailed rules toggled directly in the database
              </p>
              {editingId && loadingEdit && <p role="status" className="mt-2 text-sm text-slate-600">Loading saved plan…</p>}
              {editingId && editError && <p role="alert" className="mt-2 text-sm text-red-700">{editError}</p>}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <fieldset className="min-w-0 space-y-4" disabled={saving || loadingEdit || Boolean(editError) || Boolean(inlineEditingId)}>
              {/* Plan Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">Plan Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Premium Gold"
                  value={form.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white/50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-purple-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Price */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Cost (₹ INR)</label>
                  <input
                    type="number"
                    required
                    placeholder="1499"
                    value={form.price}
                    onChange={(e) => updateField("price", e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white/50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-purple-500 focus:outline-none"
                  />
                </div>

                {/* Duration */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Duration (Days)</label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="number"
                      required
                      placeholder="30"
                      value={form.durationDays}
                      onChange={(e) => updateField("durationDays", e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white/50 pl-8 pr-3.5 py-2.5 text-sm text-slate-900 focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Plan limits */}
              <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4">
                {/* Matches per day */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Matches</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    pattern="[0-9]{1,5}"
                    required
                    placeholder="10"
                    value={form.matchesPerDay}
                    onChange={(e) => updateField("matchesPerDay", e.target.value.replace(/[^0-9]/g, ""))}
                    className="w-full rounded-xl border border-slate-300 bg-white/50 px-3.5 py-2 text-xs text-slate-900 focus:border-purple-500 focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-500">(Use 9999 for unlimited)</span>
                </div>

                {/* Profiles per day */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Contacts</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    pattern="[0-9]{1,5}"
                    required
                    placeholder="10"
                    value={form.viewProfilesPerDay}
                    onChange={(e) => updateField("viewProfilesPerDay", e.target.value.replace(/[^0-9]/g, ""))}
                    className="w-full rounded-xl border border-slate-300 bg-white/50 px-3.5 py-2 text-xs text-slate-900 focus:border-purple-500 focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-500">(Use 9999 for unlimited)</span>
                </div>
              </div>

              {/* Feature Checkboxes */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">Feature Rules</span>

                {/* Direct Message Toggle */}
                <div className="flex items-center gap-3 bg-slate-200/80 p-3 rounded-lg border border-zinc-800/50 hover:border-zinc-700/50 transition-colors">
                  <div className="p-2 bg-purple-500/10 rounded-md text-purple-400">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <input
                    type="checkbox"
                    id="directMessaging"
                    checked={form.directMessaging}
                    onChange={(e) => updateField("directMessaging", e.target.checked)}
                    className="w-4 h-4 rounded border-slate-400 bg-white text-purple-500 focus:ring-purple-500/20 focus:ring-offset-0 transition-colors cursor-pointer"
                  />
                  <label htmlFor="directMessaging" className="text-xs text-slate-700 cursor-pointer select-none">
                    Enable Direct Messaging
                  </label>
                </div>

                {/* Video Calling Toggle */}
                <div className="flex items-center gap-3 bg-slate-200/80 p-3 rounded-lg border border-zinc-800/50 hover:border-zinc-700/50 transition-colors">
                  <div className="p-2 bg-blue-500/10 rounded-md text-blue-400">
                    <Video className="w-4 h-4" />
                  </div>
                  <input
                    type="checkbox"
                    id="videoCalling"
                    checked={form.videoCalling}
                    onChange={(e) => updateField("videoCalling", e.target.checked)}
                    className="w-4 h-4 rounded border-slate-400 bg-white text-blue-500 focus:ring-blue-500/20 focus:ring-offset-0 transition-colors cursor-pointer"
                  />
                  <label htmlFor="videoCalling" className="text-xs text-slate-700 cursor-pointer select-none">
                    Enable Video Calling
                  </label>
                </div>

                {/* Voice Calls Toggle */}
                <div className="flex items-center gap-3 bg-slate-200/80 p-3 rounded-lg border border-zinc-800/50 hover:border-zinc-700/50 transition-colors">
                  <div className="p-2 bg-amber-500/10 rounded-md text-amber-400">
                    <LifeBuoy className="w-4 h-4" />
                  </div>
                  <input
                    type="checkbox"
                    id="voiceCalling"
                    checked={form.voiceCalling}
                    onChange={(e) => updateField("voiceCalling", e.target.checked)}
                    className="w-4 h-4 rounded border-slate-400 bg-white text-amber-500 focus:ring-amber-500/20 focus:ring-offset-0 transition-colors cursor-pointer"
                  />
                  <label htmlFor="voiceCalling" className="text-xs text-slate-700 cursor-pointer select-none">
                    Enable Voice Calls
                  </label>
                </div>

                {/* Managed By Us Toggle */}
                <div className="flex items-center gap-3 bg-slate-200/80 p-3 rounded-lg border border-zinc-800/50 hover:border-zinc-700/50 transition-colors">
                  <div className="p-2 bg-pink-500/10 rounded-md text-pink-400">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <input
                    type="checkbox"
                    id="managedByUs"
                    checked={form.managedByUs}
                    onChange={(e) => updateField("managedByUs", e.target.checked)}
                    className="w-4 h-4 rounded border-slate-400 bg-white text-pink-500 focus:ring-pink-500/20 focus:ring-offset-0 transition-colors cursor-pointer"
                  />
                  <label htmlFor="managedByUs" className="text-xs text-slate-700 cursor-pointer select-none">
                    Enable Managed By Us
                  </label>
                </div>
              </div>

              {/* Status Toggle */}
              <div className="flex items-center gap-2 py-2 border-t border-slate-200 pt-4">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={form.isActive}
                  onChange={(e) => updateField("isActive", e.target.checked)}
                  className="h-4 w-4 rounded border-slate-200 bg-slate-50 accent-purple-500 text-purple-500 cursor-pointer"
                />
                <label htmlFor="isActive" className="text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  Make this pricing plan active immediately
                </label>
              </div>

              </fieldset>

              {/* Form Buttons */}
              <div className="pt-4 flex items-center justify-end gap-3">
                {editingId && (
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={saving}
                    className="flex items-center gap-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:text-slate-800 transition-all"
                  >
                    Cancel Editing
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving || loadingEdit || Boolean(editError) || Boolean(inlineEditingId)}
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 py-2.5 text-sm font-semibold text-white hover:from-purple-700 hover:to-indigo-700 transition-all disabled:opacity-50"
                >
                  {saving && !inlineEditingId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : editingId ? (
                    "Save Changes"
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Create Tier
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
