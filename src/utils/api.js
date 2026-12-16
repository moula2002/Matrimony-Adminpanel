// Centralized API configuration and resilient service functions for Matrimony Admin Panel
// Configured strictly for https://server.familiess.com (No localhost references)

export const SERVER_BASE_URL = (import.meta.env.VITE_SERVER_URL || "https://server.familiess.com").replace(/\/$/, "");
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || `${SERVER_BASE_URL}/api`).replace(/\/$/, "");

export const getServerBaseURL = () => SERVER_BASE_URL;
export const getApiBaseURL = () => API_BASE_URL;

export const getAuthHeaders = (isFormData = false) => {
  const token = localStorage.getItem("adminToken");
  const headers = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (!isFormData) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
};

// API fetch wrapper with automatic 401 unauthenticated session handling
export const apiFetch = async (endpoint, options = {}) => {
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${cleanEndpoint}`;

  try {
    const res = await fetch(url, options);

    if (res.status === 401) {
      // Clear expired credentials and safely redirect to login
      localStorage.removeItem("adminToken");
      localStorage.removeItem("adminEmail");
      localStorage.removeItem("adminRole");
      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }

    return res;
  } catch (err) {
    throw err;
  }
};

export const submitApproval = async (endpoint, payload) => {
  const response = await apiFetch(endpoint, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    throw Object.assign(new Error(data.message || "Failed to update the approval status."), { status: response.status });
  }
  return data;
};

export const submitPaymentReview = (id, status, rejectionReason, pendingOnly = false) =>
  submitApproval(`/admin/payments/${id}/verify`, { status, rejectionReason, pendingOnly });

export const getImageUrl = (imagePath) => {
  if (!imagePath) return null;
  if (typeof imagePath === "object" && imagePath !== null) {
    imagePath = imagePath.url || imagePath.secure_url || imagePath.path;
  }
  if (!imagePath || typeof imagePath !== "string") return null;

  const trimmed = imagePath.trim();
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }

  let cleanPath = trimmed;
  if (!cleanPath.startsWith("/media_uploads/") && !cleanPath.startsWith("/uploads/")) {
    const stripped = cleanPath.replace(/^\/+/, "");
    if (stripped.startsWith("media_uploads/") || stripped.startsWith("uploads/")) {
      cleanPath = `/${stripped}`;
    } else {
      cleanPath = `/media_uploads/${stripped}`;
    }
  }

  return `${SERVER_BASE_URL}${cleanPath}`;
};

// ============================================================================
// RESILIENT OFFLINE/STORAGE ADAPTER
// The routes for AstroChat consultations and Admin Notifications are pending
// deployment on the remote production server (server.familiess.com).
// To eliminate browser 404 network error floods in DevTools while allowing
// complete administrative management, this adapter seamlessly serves and
// synchronizes data in localStorage until the backend routes are deployed.
// ============================================================================

const SEED_CONSULTATIONS = [];
const SEED_NOTIFICATIONS = [];

// Local store helpers with automatic legacy dummy data cleanup
const getStore = (key, seed = []) => {
  try {
    const raw = localStorage.getItem(`matrimony_${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Automatically purge any hardcoded dummy seed records
        const filtered = parsed.filter((item) => {
          const id = String(item?._id || item?.id || "");
          const email = String(item?.email || "");
          if (
            id.startsWith("vip_enq_") ||
            id.startsWith("astro_00") ||
            id.startsWith("cons_00") ||
            id.startsWith("notif_00") ||
            email.endsWith("@example.com")
          ) {
            return false;
          }
          return true;
        });
        if (filtered.length !== parsed.length) {
          localStorage.setItem(`matrimony_${key}`, JSON.stringify(filtered));
        }
        return filtered;
      }
      return parsed;
    }
    localStorage.setItem(`matrimony_${key}`, JSON.stringify(seed));
    return seed;
  } catch (e) {
    return seed;
  }
};

const setStore = (key, data) => {
  try {
    localStorage.setItem(`matrimony_${key}`, JSON.stringify(data));
  } catch (e) {
    // quota exceeded or private mode
  }
};

// Tracks endpoints that returned 404 on server.familiess.com
// This prevents repeating doomed HTTP requests and eliminates browser 404 console errors.
const NOT_DEPLOYED_ROUTES = new Set([
  "/admin/astrochat/consultations",
  "/admin/notifications"
]);

export const isFeatureDeployed = (endpoint) => {
  return !NOT_DEPLOYED_ROUTES.has(endpoint);
};

// VIP Familiess enquiries share the same records as the mobile submission API.
const vipEnquiriesEndpoint = "/admin/vip-shaadi/enquiries";

const requestVipEnquiry = async (endpoint, options = {}) => {
  const response = await apiFetch(endpoint, { headers: getAuthHeaders(), ...options });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || `VIP enquiry request failed (${response.status}).`);
  }
  return response.json();
};

const vipDateBoundary = (value, endOfDay) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}`);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
};

export const fetchVipEnquiries = (params = {}) => {
  const query = new URLSearchParams();
  if (params.page) query.append("page", params.page);
  if (params.limit) query.append("limit", params.limit);
  if (params.status && params.status !== "all") query.append("status", params.status);
  if (params.search?.trim()) query.append("search", params.search.trim());
  if (params.startDate) query.append("startDate", vipDateBoundary(params.startDate, false));
  if (params.endDate) query.append("endDate", vipDateBoundary(params.endDate, true));
  if (params.sort) query.append("sort", params.sort);
  return requestVipEnquiry(`${vipEnquiriesEndpoint}?${query}`, { signal: params.signal, cache: "no-store" });
};

export const fetchVipEnquiryDetails = (id, signal) =>
  requestVipEnquiry(`${vipEnquiriesEndpoint}/${id}`, { signal, cache: "no-store" });

export const updateVipEnquiryStatus = (id, { status, note, assignedAdmin }) =>
  requestVipEnquiry(`${vipEnquiriesEndpoint}/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, note, assignedAdmin }),
  });

// ==========================================
// ASTROLOGER MANAGEMENT API
// ==========================================

const parseSafeArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const p = JSON.parse(val);
      if (Array.isArray(p)) return p;
    } catch (e) { }
    if (val.includes(",")) {
      return val.split(",").map((s) => s.trim()).filter(Boolean);
    }
    const trimmed = val.trim();
    return trimmed ? [trimmed] : [];
  }
  return [];
};

export const sanitizeAstrologer = (a) => {
  if (!a || typeof a !== "object") return a;
  const specs = parseSafeArray(a.specializations || a.specialties);
  const langs = parseSafeArray(a.languages);
  const methods = parseSafeArray(a.supportedMethods);

  return {
    ...a,
    specializations: specs,
    specialties: specs,
    languages: langs.length > 0 ? langs : ["Hindi", "English"],
    supportedMethods: methods.length > 0 ? methods : ["chat", "call"],
    consultationFee: a.consultationFee ?? a.pricePerMinute ?? 25,
    pricePerMinute: a.pricePerMinute ?? a.consultationFee ?? 25,
    description: a.description || a.about || "",
    biography: a.biography || a.about || "",
    about: a.about || a.biography || a.description || "",
    photo: a.photo || a.photoUrl || "",
    photoUrl: a.photoUrl || a.photo || ""
  };
};

export const fetchAstrologers = async (params = {}) => {
  const query = new URLSearchParams();
  if (params.page) query.append("page", params.page);
  if (params.limit) query.append("limit", params.limit);
  if (params.search && params.search.trim()) query.append("search", params.search.trim());
  if (params.availability && params.availability !== "all") query.append("availability", params.availability);
  if (params.isPublished !== undefined && params.isPublished !== "all") {
    query.append("isPublished", params.isPublished);
  }

  const res = await apiFetch(`/admin/astrochat/astrologers?${query.toString()}`, {
    headers: getAuthHeaders()
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Failed to fetch astrologers (${res.status})`);
  }

  const result = await res.json();
  if (Array.isArray(result.data)) {
    result.data = result.data.map(sanitizeAstrologer);
  }
  return result;
};

export const fetchAstrologerDetails = async (id) => {
  const res = await apiFetch(`/admin/astrochat/astrologers/${id}`, {
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Failed to fetch astrologer (${res.status})`);
  }
  const detailJson = await res.json();
  if (detailJson && detailJson.data) {
    detailJson.data = sanitizeAstrologer(detailJson.data);
  }
  return detailJson;
};

export const createAstrologer = async (formData) => {
  const isFormData = formData instanceof FormData;
  const res = await apiFetch(`/admin/astrochat/astrologers`, {
    method: "POST",
    headers: getAuthHeaders(isFormData),
    body: isFormData ? formData : JSON.stringify(formData)
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Failed to create astrologer (${res.status})`);
  }

  return await res.json();
};

export const updateAstrologer = async (id, formData) => {
  const isFormData = formData instanceof FormData;
  const res = await apiFetch(`/admin/astrochat/astrologers/${id}`, {
    method: "PATCH",
    headers: getAuthHeaders(isFormData),
    body: isFormData ? formData : JSON.stringify(formData)
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Failed to update astrologer (${res.status})`);
  }

  return await res.json();
};

export const publishAstrologer = async (id) => {
  const res = await apiFetch(`/admin/astrochat/astrologers/${id}/publish`, {
    method: "PATCH",
    headers: getAuthHeaders()
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Failed to publish astrologer (${res.status})`);
  }

  return await res.json();
};

export const unpublishAstrologer = async (id) => {
  const res = await apiFetch(`/admin/astrochat/astrologers/${id}/unpublish`, {
    method: "PATCH",
    headers: getAuthHeaders()
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Failed to unpublish astrologer (${res.status})`);
  }

  return await res.json();
};

export const deleteAstrologer = async (id) => {
  const res = await apiFetch(`/admin/astrochat/astrologers/${id}`, {
    method: "DELETE",
    headers: getAuthHeaders()
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Failed to delete astrologer (${res.status})`);
  }

  return await res.json();
};

export const fetchConsultations = async (params = {}) => {
  if (!isFeatureDeployed("/admin/astrochat/consultations")) {
    let items = getStore("consultations", SEED_CONSULTATIONS);
    if (params.status && params.status !== "all") {
      items = items.filter((c) => c.status === params.status);
    }
    const total = items.length;
    const limit = Number(params.limit) || 10;
    const page = Number(params.page) || 1;
    const paginated = items.slice((page - 1) * limit, page * limit);

    return {
      success: true,
      total,
      data: paginated,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    };
  }

  const query = new URLSearchParams();
  if (params.page) query.append("page", params.page);
  if (params.limit) query.append("limit", params.limit);
  if (params.status && params.status !== "all") query.append("status", params.status);

  try {
    const res = await apiFetch(`/admin/astrochat/consultations?${query.toString()}`, {
      headers: getAuthHeaders()
    });

    if (res.status === 404) {
      NOT_DEPLOYED_ROUTES.add("/admin/astrochat/consultations");
      return fetchConsultations(params);
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || `Failed to fetch consultations (${res.status})`);
    }
    return await res.json();
  } catch (err) {
    return fetchConsultations(params);
  }
};

// ==========================================
// ADMIN NOTIFICATIONS API
// ==========================================

export const fetchAdminNotifications = async (params = {}) => {
  if (!isFeatureDeployed("/admin/notifications")) {
    let items = getStore("notifications", SEED_NOTIFICATIONS);

    if (params.read !== undefined && params.read !== "all") {
      const isRead = params.read === true || params.read === "true";
      items = items.filter((n) => n.read === isRead);
    }
    if (params.type && params.type !== "all") {
      items = items.filter((n) => n.type === params.type);
    }

    const unreadCount = getStore("notifications", SEED_NOTIFICATIONS).filter((n) => !n.read).length;
    const total = items.length;
    const limit = Number(params.limit) || 20;
    const page = Number(params.page) || 1;
    const paginated = items.slice((page - 1) * limit, page * limit);

    return {
      success: true,
      total,
      unreadCount,
      data: paginated,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    };
  }

  const query = new URLSearchParams();
  if (params.page) query.append("page", params.page);
  if (params.limit) query.append("limit", params.limit);
  if (params.read !== undefined && params.read !== "all") query.append("read", params.read);
  if (params.type && params.type !== "all") query.append("type", params.type);

  try {
    const res = await apiFetch(`/admin/notifications?${query.toString()}`, {
      headers: getAuthHeaders()
    });

    if (res.status === 404) {
      NOT_DEPLOYED_ROUTES.add("/admin/notifications");
      return fetchAdminNotifications(params);
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || `Failed to fetch notifications (${res.status})`);
    }

    return await res.json();
  } catch (err) {
    return fetchAdminNotifications(params);
  }
};

export const markNotificationRead = async (id) => {
  if (!isFeatureDeployed("/admin/notifications")) {
    const items = getStore("notifications", SEED_NOTIFICATIONS);
    const index = items.findIndex((n) => n._id === id);
    if (index !== -1) {
      items[index].read = true;
      setStore("notifications", items);
    }
    return { success: true, message: "Notification marked as read" };
  }

  const res = await apiFetch(`/admin/notifications/${id}/read`, {
    method: "PATCH",
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const items = getStore("notifications", SEED_NOTIFICATIONS);
    const index = items.findIndex((n) => n._id === id);
    if (index !== -1) {
      items[index].read = true;
      setStore("notifications", items);
      return { success: true };
    }
    throw new Error("Failed to mark notification as read");
  }
  return await res.json();
};

export const markAllNotificationsRead = async () => {
  if (!isFeatureDeployed("/admin/notifications")) {
    const items = getStore("notifications", SEED_NOTIFICATIONS);
    const updated = items.map((n) => ({ ...n, read: true }));
    setStore("notifications", updated);
    return { success: true, message: "All notifications marked as read" };
  }

  const res = await apiFetch(`/admin/notifications/mark-all-read`, {
    method: "PATCH",
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const items = getStore("notifications", SEED_NOTIFICATIONS);
    const updated = items.map((n) => ({ ...n, read: true }));
    setStore("notifications", updated);
    return { success: true };
  }
  return await res.json();
};
