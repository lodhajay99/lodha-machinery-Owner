"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Database,
  Edit3,
  ExternalLink,
  FolderPlus,
  ImagePlus,
  Lock,
  LogOut,
  MessageSquareText,
  Package,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  ShoppingBag,
  Tags,
  Trash2,
  Type,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Booking, Customer, Enquiry, ExtraField, Product } from "@/types";
import { formatINR } from "@/lib/products";
import { isSupabaseConfigured } from "@/lib/supabase/client";

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "lodha2026";
const CUSTOMER_SITE_URL =
  process.env.NEXT_PUBLIC_CUSTOMER_SITE_URL || "http://localhost:3000";

type AdminTab = "products" | "catalogs" | "bookings" | "enquiries" | "customers";

function emptyProduct(): Omit<Product, "id" | "slug"> {
  return {
    name: "",
    category: "Tractors",
    rate: 0,
    rate_unit: "Unit",
    image_url: "/images/lodha-logo.jpg",
    horsepower: "",
    warranty: "2 Years Warranty",
    stock_status: "In Stock",
    badge: "",
    short_description: "",
    specs: { Engine: "", Capacity: "" },
    extra_fields: [],
    featured: false,
  };
}

export default function OwnerPortalPage() {
  const supabaseReady = isSupabaseConfigured();
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");

  const [activeTab, setActiveTab] = useState<AdminTab>("products");
  const [products, setProducts] = useState<Product[]>([]);
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [setupNeeded, setSetupNeeded] = useState(false);

  // Zomato-style Live Notification & Voice Intimation State
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [liveAlerts, setLiveAlerts] = useState<
    {
      id: string;
      kind: "booking" | "enquiry";
      title: string;
      subtitle: string;
      detail: string;
      time: string;
    }[]
  >([]);
  const knownBookingIdsRef = useRef<Set<string> | null>(null);
  const knownEnquiryIdsRef = useRef<Set<string> | null>(null);

  // Catalog Types Manager State
  const [newCatalogInput, setNewCatalogInput] = useState("");
  const [renamingCatalog, setRenamingCatalog] = useState<string | null>(null);
  const [renameCatalogValue, setRenameCatalogValue] = useState("");

  // Product Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [form, setForm] = useState<Omit<Product, "id" | "slug">>(emptyProduct());
  const [newCategoryMode, setNewCategoryMode] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingProduct, setSavingProduct] = useState(false);

  // Specs editor helper
  const [newSpecKey, setNewSpecKey] = useState("");
  const [newSpecVal, setNewSpecVal] = useState("");
  const [paidDrafts, setPaidDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof window !== "undefined" && sessionStorage.getItem("lodha_owner_unlocked") === "1") {
      setUnlocked(true);
    }
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const playChimeAndSpeak = useCallback(
    (spokenText: string) => {
      if (!voiceEnabled || typeof window === "undefined") return;

      // 1. Crisp Zomato-style two-tone chime via Web Audio API
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const playTone = (freq: number, startOffset: number, duration: number) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
            gain.gain.setValueAtTime(0.22, ctx.currentTime + startOffset);
            gain.gain.exponentialRampToValueAtTime(
              0.001,
              ctx.currentTime + startOffset + duration
            );
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + startOffset);
            osc.stop(ctx.currentTime + startOffset + duration);
          };
          playTone(880, 0, 0.22);
          playTone(1174.66, 0.18, 0.35);
        }
      } catch {
        // Ignore audio context errors
      }

      // 2. Voice Intimation via SpeechSynthesis
      try {
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(spokenText);
          utterance.rate = 1.0;
          utterance.pitch = 1.05;
          utterance.volume = 1.0;
          window.speechSynthesis.speak(utterance);
        }
      } catch {
        // Ignore speech synthesis errors
      }
    },
    [voiceEnabled]
  );

  const loadAllData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [prodRes, catRes, bookRes, enqRes, custRes] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/categories"),
        fetch("/api/bookings?scope=admin"),
        fetch("/api/enquiries"),
        fetch("/api/customers"),
      ]);
      const [prodData, catData, bookData, enqData, custData] = await Promise.all([
        prodRes.json(),
        catRes.json(),
        bookRes.json(),
        enqRes.json(),
        custRes.json(),
      ]);
      const nextBookings: Booking[] = bookData.bookings || [];
      const nextEnquiries: Enquiry[] = enqData.enquiries || [];

      // Detect new bookings or enquiries (after initial load)
      if (knownBookingIdsRef.current === null) {
        knownBookingIdsRef.current = new Set(nextBookings.map((b) => b.id));
      } else {
        const newBookings = nextBookings.filter(
          (b) => !knownBookingIdsRef.current!.has(b.id)
        );
        if (newBookings.length > 0) {
          newBookings.forEach((b) => knownBookingIdsRef.current!.add(b.id));
          const latest = newBookings[0];
          setLiveAlerts((prev) => [
            {
              id: `alert-b-${latest.id}`,
              kind: "booking",
              title: `New Booking: ${latest.booking_code}`,
              subtitle: `${latest.customer_name} (${latest.customer_phone})`,
              detail: `${latest.product_name} × ${latest.quantity} — ${formatINR(
                latest.total_amount
              )}`,
              time: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
          playChimeAndSpeak(
            `New booking received from ${latest.customer_name} for ${latest.product_name}. Total amount ${latest.total_amount} rupees.`
          );
        }
      }

      if (knownEnquiryIdsRef.current === null) {
        knownEnquiryIdsRef.current = new Set(nextEnquiries.map((e) => e.id));
      } else {
        const newEnquiries = nextEnquiries.filter(
          (e) => !knownEnquiryIdsRef.current!.has(e.id)
        );
        if (newEnquiries.length > 0) {
          newEnquiries.forEach((e) => knownEnquiryIdsRef.current!.add(e.id));
          const latest = newEnquiries[0];
          setLiveAlerts((prev) => [
            {
              id: `alert-e-${latest.id}`,
              kind: "enquiry",
              title: `New Enquiry: ${latest.enquiry_code}`,
              subtitle: `${latest.customer_name} (${latest.customer_phone})`,
              detail: `${latest.product_name || "General Enquiry"} — ${latest.message}`,
              time: new Date().toLocaleTimeString(),
            },
            ...prev,
          ]);
          playChimeAndSpeak(
            `New enquiry message received from ${latest.customer_name} regarding ${
              latest.product_name || "machinery"
            }.`
          );
        }
      }

      setProducts(prodData.products || []);
      setCustomCategories(catData.categories || []);
      setBookings(nextBookings);
      setEnquiries(nextEnquiries);
      setCustomers(custData.customers || []);
      setSetupNeeded(
        Boolean(prodData.setupNeeded || catData.setupNeeded || bookData.setupNeeded || enqData.setupNeeded)
      );
    } catch {
      if (!silent) showToast("Error loading data");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [playChimeAndSpeak]);

  useEffect(() => {
    if (unlocked) {
      loadAllData(false);
      const timer = setInterval(() => {
        loadAllData(true);
      }, 5000);
      return () => clearInterval(timer);
    }
  }, [unlocked, loadAllData]);

  const categories = useMemo(() => {
    const base = new Set([...customCategories, ...products.map((p) => p.category)]);
    return Array.from(base).filter(Boolean);
  }, [customCategories, products]);

  const handleAddCatalogType = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCatalogInput.trim();
    if (!name) return;
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      setNewCatalogInput("");
      showToast(`Added catalog type "${name}"`);
      await loadAllData();
    }
  };

  const handleRenameCatalogType = async (oldName: string) => {
    const newName = renameCatalogValue.trim();
    if (!newName || newName === oldName) {
      setRenamingCatalog(null);
      return;
    }
    const res = await fetch("/api/categories", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ oldName, newName }),
    });
    if (res.ok) {
      setRenamingCatalog(null);
      showToast(`Renamed "${oldName}" to "${newName}" across all products`);
      await loadAllData();
    }
  };

  const handleDeleteCatalogType = async (name: string) => {
    const count = products.filter((p) => p.category === name).length;
    if (count > 0) {
      showToast(`Cannot delete "${name}" while ${count} product(s) use it. Rename or move them first.`);
      return;
    }
    const res = await fetch(`/api/categories?name=${encodeURIComponent(name)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast(`Removed catalog type "${name}"`);
      await loadAllData();
    }
  };

  const totalRevenue = useMemo(
    () =>
      bookings
        .filter((b) => b.status !== "Cancelled")
        .reduce((acc, b) => acc + Number(b.total_amount || 0), 0),
    [bookings]
  );

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === ADMIN_PIN) {
      sessionStorage.setItem("lodha_owner_unlocked", "1");
      setUnlocked(true);
      setPinError("");
    } else {
      setPinError("Incorrect Owner PIN. Default PIN is lodha2026");
    }
  };

  const handleLock = () => {
    sessionStorage.removeItem("lodha_owner_unlocked");
    setUnlocked(false);
    setPinInput("");
  };

  const openAddProduct = () => {
    setEditingId(null);
    setForm(emptyProduct());
    setNewCategoryMode(false);
    setNewCategoryName("");
    setShowProductForm(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      category: p.category,
      rate: p.rate,
      rate_unit: p.rate_unit,
      image_url: p.image_url,
      horsepower: p.horsepower || "",
      warranty: p.warranty || "2 Years Warranty",
      stock_status: p.stock_status,
      badge: p.badge || "",
      short_description: p.short_description,
      specs: { ...(p.specs || {}) },
      extra_fields: Array.isArray(p.extra_fields) ? [...p.extra_fields] : [],
      featured: p.featured,
    });
    setNewCategoryMode(false);
    setNewCategoryName("");
    setShowProductForm(true);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setForm((prev) => ({ ...prev, image_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const addExtraField = () => {
    const newField: ExtraField = {
      id: `ef-${Date.now()}`,
      label: "Extra Detail",
      type: "text",
      value: "",
    };
    setForm((prev) => ({
      ...prev,
      extra_fields: [...(prev.extra_fields || []), newField],
    }));
  };

  const updateExtraField = (id: string, patch: Partial<ExtraField>) => {
    setForm((prev) => ({
      ...prev,
      extra_fields: (prev.extra_fields || []).map((f) =>
        f.id === id ? { ...f, ...patch } : f
      ),
    }));
  };

  const removeExtraField = (id: string) => {
    setForm((prev) => ({
      ...prev,
      extra_fields: (prev.extra_fields || []).filter((f) => f.id !== id),
    }));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);

    const finalCategory =
      newCategoryMode && newCategoryName.trim() ? newCategoryName.trim() : form.category;

    const payload = {
      ...form,
      id: editingId || undefined,
      category: finalCategory,
      rate: Number(form.rate),
    };

    try {
      const res = await fetch("/api/products", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save product");

      showToast(
        editingId
          ? "Product updated! Customer website synced."
          : "New product published to customer website!"
      );
      setShowProductForm(false);
      await loadAllData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}" from the customer website?`)) return;
    try {
      const res = await fetch(`/api/products?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        showToast(`Deleted "${name}"`);
        await loadAllData();
      }
    } catch {
      showToast("Failed to delete product");
    }
  };

  const updateBookingStatus = async (id: string, status: string) => {
    await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
    showToast(`Booking marked as ${status}`);
  };

  const updateBookingPayment = async (id: string, paidAmount: number) => {
    const cleanAmount = Math.max(0, Math.round(paidAmount || 0));
    await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, paid_amount: cleanAmount }),
    });
    setBookings((prev) =>
      prev.map((b) => (b.id === id ? { ...b, paid_amount: cleanAmount } : b))
    );
    showToast(`Saved paid amount: ${formatINR(cleanAmount)}`);
  };

  const updateEnquiryStatus = async (id: string, status: string) => {
    await fetch("/api/enquiries", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    setEnquiries((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)));
    showToast(`Enquiry marked as ${status}`);
  };

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] bg-grid-pattern flex items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-3d w-full max-w-md rounded-3xl p-8"
        >
          <div className="mb-6 flex items-center gap-3.5">
            <img
              src="/images/lodha-logo.jpg"
              alt="Lodha Machinery"
              className="h-14 w-14 rounded-2xl border border-slate-200 bg-white object-contain p-1 shadow-md"
            />
            <div>
              <h1 className="font-display text-xl font-extrabold text-slate-900">
                Lodha Owner Portal
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Private Backend Software • Separate from Customer Site
              </p>
            </div>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Lock className="h-3.5 w-3.5 text-[#21338e]" />
                Enter Owner PIN
              </label>
              <input
                type="password"
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Default PIN: lodha2026"
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#21338e]"
              />
            </div>

            {pinError && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">
                {pinError}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-[#0b6b3a] to-[#21338e] py-3 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
            >
              Unlock Owner Control Center
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] bg-grid-pattern">
      {/* Owner Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src="/images/lodha-logo.jpg"
              alt="Lodha Machinery"
              className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-sm"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display text-base font-extrabold text-[#0b6b3a] sm:text-lg">
                  LODHA
                </span>
                <span className="font-display text-base font-extrabold text-[#21338e] sm:text-lg">
                  OWNER ADMIN
                </span>
              </div>
              <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Website Backbone • Products, Bookings &amp; Enquiries
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const next = !voiceEnabled;
                setVoiceEnabled(next);
                if (next) {
                  playChimeAndSpeak("Voice notifications enabled for Lodha Machinery.");
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                voiceEnabled
                  ? "border-emerald-200 bg-emerald-50 text-[#0b6b3a]"
                  : "border-slate-200 bg-white text-slate-500"
              }`}
              title="Toggle Zomato-style voice notifications"
            >
              {voiceEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {voiceEnabled ? "Voice Alert ON" : "Voice OFF"}
              </span>
            </button>
            <span
              className={`hidden items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold sm:inline-flex ${
                supabaseReady
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border border-amber-200 bg-amber-50 text-amber-700"
              }`}
            >
              <Database className="h-3 w-3" />
              {supabaseReady ? "Supabase Cloud" : "Shared Local Store"}
            </span>
            <a
              href={CUSTOMER_SITE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-[#21338e] hover:bg-slate-50 sm:px-3.5"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Customer Website</span>
            </a>
            <button
              onClick={handleLock}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-3.5 w-3.5" />
              Lock
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-2xl bg-[#0d1526] px-5 py-3 text-xs font-bold text-white shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* ZOMATO-STYLE LIVE BOOKING & ENQUIRY POPUP ALERTS */}
      {liveAlerts.length > 0 && (
        <div className="fixed inset-x-3 top-20 z-50 flex flex-col gap-3 sm:inset-x-auto sm:right-4 sm:w-full sm:max-w-sm">
          {liveAlerts.slice(0, 3).map((alert) => (
            <motion.div
              key={alert.id}
              initial={{ opacity: 0, x: 40, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              className={`rounded-2xl border-2 bg-white p-4 shadow-2xl ${
                alert.kind === "booking"
                  ? "border-[#0b6b3a] shadow-emerald-600/20"
                  : "border-amber-500 shadow-amber-500/20"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 animate-ping rounded-full ${
                      alert.kind === "booking" ? "bg-[#0b6b3a]" : "bg-amber-500"
                    }`}
                  />
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-wider ${
                      alert.kind === "booking" ? "text-[#0b6b3a]" : "text-amber-700"
                    }`}
                  >
                    {alert.kind === "booking" ? "New Booking Alert" : "New Enquiry Message"}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400">{alert.time}</span>
              </div>

              <h4 className="mt-1.5 font-display text-sm font-extrabold text-slate-900">
                {alert.title}
              </h4>
              <p className="text-xs font-semibold text-[#21338e]">{alert.subtitle}</p>
              <p className="mt-1 line-clamp-2 text-xs text-slate-600">{alert.detail}</p>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab(alert.kind === "booking" ? "bookings" : "enquiries");
                    setLiveAlerts((prev) => prev.filter((a) => a.id !== alert.id));
                  }}
                  className="flex-1 rounded-xl bg-gradient-to-r from-[#0b6b3a] to-[#21338e] py-2 text-xs font-bold text-white"
                >
                  Open {alert.kind === "booking" ? "Bookings" : "Enquiries"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLiveAlerts((prev) => prev.filter((a) => a.id !== alert.id))
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Dismiss
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {setupNeeded && (
          <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-xs text-amber-900 shadow-sm">
            <strong>Supabase Tables Not Created Yet:</strong> Your Supabase keys are connected, and all features are currently running smoothly on the <strong>Shared Local Store</strong>. To sync with Supabase Cloud, paste <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">supabase/schema.sql</code> into your Supabase SQL Editor and click Run.
          </div>
        )}

        {/* Top Action Bar */}
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="font-display text-3xl font-extrabold text-slate-900">
              Owner Control Center
            </h1>
            <p className="text-sm text-slate-600">
              Every product, image, catalog category, and extra option you save here appears live on the Customer Website.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => loadAllData(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Data
            </button>
            <button
              onClick={openAddProduct}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0b6b3a] to-[#21338e] px-5 py-2.5 text-xs font-bold text-white shadow-lg transition hover:scale-[1.02]"
            >
              <Plus className="h-4 w-4" />
              Add New Product
            </button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
          {[
            {
              label: "Live Products",
              value: products.length,
              sub: `${categories.length} Catalog Categories`,
              icon: Package,
              color: "text-[#0b6b3a]",
            },
            {
              label: "Registered Customers",
              value: customers.length,
              sub: "Signed up on Website",
              icon: Users,
              color: "text-[#21338e]",
            },
            {
              label: "Customer Bookings",
              value: bookings.length,
              sub: "Saved in Database",
              icon: ShoppingBag,
              color: "text-[#21338e]",
            },
            {
              label: "Booked Revenue",
              value: formatINR(totalRevenue),
              sub: "Active Reservations",
              icon: ShieldCheck,
              color: "text-emerald-600",
            },
            {
              label: "Customer Enquiries",
              value: enquiries.length,
              sub: `${enquiries.filter((e) => e.status === "New").length} New Unread`,
              icon: MessageSquareText,
              color: "text-amber-600",
            },
          ].map((kpi) => (
            <div key={kpi.label} className="glass-3d rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {kpi.label}
                </span>
                <kpi.icon className={`h-5 w-5 ${kpi.color}`} />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-slate-900">
                {kpi.value}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{kpi.sub}</p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="mb-6 flex flex-wrap gap-2">
          {(
            [
              { id: "products", label: `Products (${products.length})`, icon: Package },
              { id: "catalogs", label: `Catalog Types (${categories.length})`, icon: Tags },
              { id: "bookings", label: `Booked Details (${bookings.length})`, icon: ShoppingBag },
              {
                id: "enquiries",
                label: `Customer Enquiries (${enquiries.length})`,
                icon: MessageSquareText,
              },
              {
                id: "customers",
                label: `Customers (${customers.length})`,
                icon: Users,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-bold transition sm:text-sm ${
                activeTab === tab.id
                  ? "bg-gradient-to-r from-[#0b6b3a] to-[#21338e] text-white shadow-md"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: PRODUCTS */}
        {activeTab === "products" && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {loading
              ? [1, 2, 3].map((i) => (
                  <div key={i} className="h-60 animate-pulse rounded-3xl bg-white/70 p-6" />
                ))
              : products.map((p) => (
                  <div key={p.id} className="glass-3d flex flex-col rounded-3xl p-5">
                    <div className="flex items-start gap-4">
                      <img
                        src={p.image_url}
                        alt={p.name}
                        className="h-20 w-24 rounded-xl border border-slate-100 bg-white object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="inline-block rounded-full bg-[#21338e]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#21338e]">
                          {p.category}
                        </span>
                        <h3 className="mt-1 truncate font-display text-base font-extrabold text-slate-900">
                          {p.name}
                        </h3>
                        <p className="font-display text-lg font-bold text-[#0b6b3a]">
                          {formatINR(p.rate)}
                          <span className="text-xs font-normal text-slate-500">
                            {" "}
                            / {p.rate_unit}
                          </span>
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 line-clamp-2 text-xs text-slate-600">
                      {p.short_description}
                    </p>

                    {p.extra_fields && p.extra_fields.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {p.extra_fields.map((ef) => (
                          <span
                            key={ef.id}
                            className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#0b6b3a]"
                          >
                            {ef.label}:{" "}
                            {ef.type === "select"
                              ? `${(ef.options || []).length} options`
                              : ef.value}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-auto flex gap-2 pt-4">
                      <button
                        onClick={() => openEditProduct(p)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 transition hover:border-[#21338e] hover:text-[#21338e]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit &amp; Extra Details
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(p.id, p.name)}
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-rose-600 transition hover:bg-rose-100"
                        title="Delete Product"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
          </div>
        )}

        {/* TAB 2: CATALOG TYPES MANAGER */}
        {activeTab === "catalogs" && (
          <div className="space-y-6">
            {/* Add New Catalog Type */}
            <form
              onSubmit={handleAddCatalogType}
              className="glass-3d flex flex-col gap-3 rounded-3xl p-6 sm:flex-row sm:items-center"
            >
              <div className="flex-1">
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#0b6b3a]">
                  Add New Catalog Type
                </label>
                <input
                  type="text"
                  required
                  value={newCatalogInput}
                  onChange={(e) => setNewCatalogInput(e.target.value)}
                  placeholder="e.g. Solar Pumps, Irrigation, Trailers, Spare Parts..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#0b6b3a]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 self-end rounded-xl bg-gradient-to-r from-[#0b6b3a] to-[#21338e] px-6 py-2.5 text-xs font-bold text-white shadow-lg transition hover:brightness-110 sm:py-3"
              >
                <FolderPlus className="h-4 w-4" />
                Add Catalog Type
              </button>
            </form>

            {/* Existing Catalog Types List */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => {
                const count = products.filter((p) => p.category === cat).length;
                const isRenaming = renamingCatalog === cat;

                return (
                  <div
                    key={cat}
                    className="glass-3d flex flex-col justify-between gap-4 rounded-2xl p-5"
                  >
                    {isRenaming ? (
                      <div className="space-y-2">
                        <label className="text-[11px] font-bold uppercase text-[#21338e]">
                          Rename Catalog Type
                        </label>
                        <input
                          type="text"
                          value={renameCatalogValue}
                          onChange={(e) => setRenameCatalogValue(e.target.value)}
                          className="w-full rounded-xl border border-[#21338e] bg-white px-3 py-2 text-sm font-semibold outline-none"
                          autoFocus
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleRenameCatalogType(cat)}
                            className="flex-1 rounded-xl bg-[#0b6b3a] py-2 text-xs font-bold text-white"
                          >
                            Save Name
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingCatalog(null)}
                            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display text-lg font-extrabold text-slate-900">
                              {cat}
                            </h3>
                            <p className="text-xs font-medium text-slate-500">
                              {count} {count === 1 ? "Product" : "Products"}
                            </p>
                          </div>
                          <span className="rounded-full bg-[#21338e]/10 px-2.5 py-1 text-[11px] font-bold text-[#21338e]">
                            Active
                          </span>
                        </div>

                        <div className="flex gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingCatalog(cat);
                              setRenameCatalogValue(cat);
                            }}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 hover:border-[#21338e] hover:text-[#21338e]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Change / Rename
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCatalogType(cat)}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-600 hover:bg-rose-100"
                            title="Delete empty catalog type"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: BOOKINGS */}
        {activeTab === "bookings" && (
          <div className="space-y-4">
            {bookings.length === 0 ? (
              <div className="glass-3d rounded-3xl p-12 text-center text-sm text-slate-500">
                No customer bookings recorded yet. Bookings made on the Customer Website appear
                here automatically.
              </div>
            ) : (
              bookings.map((b) => (
                <div
                  key={b.id}
                  className="glass-3d flex flex-col justify-between gap-4 rounded-3xl p-6 lg:flex-row lg:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#21338e]/10 px-2.5 py-1 font-mono text-xs font-bold text-[#21338e]">
                        {b.booking_code}
                      </span>
                      <span className="text-xs text-slate-500">
                        {new Date(b.created_at).toLocaleString()}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-extrabold text-slate-900">
                      {b.product_name} × {b.quantity}{" "}
                      <span className="text-[#0b6b3a]">({formatINR(b.total_amount)})</span>
                    </h3>
                    <p className="text-xs text-slate-700">
                      <strong>Customer:</strong> {b.customer_name} • {b.customer_phone} •{" "}
                      {b.customer_email}
                    </p>
                    <p className="text-xs text-slate-600">
                      <strong>Delivery:</strong> {b.delivery_mode} ({b.preferred_date}) —{" "}
                      {b.delivery_address}
                    </p>
                    {b.notes && (
                      <p className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                        <strong>Notes / Options:</strong> {b.notes}
                      </p>
                    )}

                    {/* Paid & Remaining Payment Tracker */}
                    {(() => {
                      const paid = Number(b.paid_amount || 0);
                      const remaining = Math.max(0, Number(b.total_amount || 0) - paid);
                      const draftVal =
                        paidDrafts[b.id] !== undefined ? paidDrafts[b.id] : String(paid);
                      return (
                        <div className="mt-3 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50/90 p-3 text-xs sm:flex sm:flex-wrap sm:items-center">
                          <div>
                            <span className="block text-[10px] font-bold uppercase text-slate-400">
                              Total Rate
                            </span>
                            <span className="font-bold text-slate-800">
                              {formatINR(b.total_amount)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-[#0b6b3a]">Paid ₹:</span>
                            <input
                              type="number"
                              min={0}
                              max={b.total_amount}
                              value={draftVal}
                              onChange={(e) =>
                                setPaidDrafts((prev) => ({ ...prev, [b.id]: e.target.value }))
                              }
                              className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-[#0b6b3a]"
                            />
                            <button
                              type="button"
                              onClick={() => updateBookingPayment(b.id, Number(draftVal))}
                              className="rounded-lg bg-[#0b6b3a] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#074f2a]"
                            >
                              Save
                            </button>
                          </div>

                          <div className="ml-auto text-right">
                            <span className="block text-[10px] font-bold uppercase text-slate-400">
                              Remaining
                            </span>
                            <span
                              className={`font-display text-sm font-extrabold ${
                                remaining === 0 ? "text-emerald-600" : "text-rose-600"
                              }`}
                            >
                              {remaining === 0 ? "Fully Paid (₹0)" : formatINR(remaining)}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center">
                    <select
                      value={b.status}
                      onChange={(e) => updateBookingStatus(b.id, e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0b6b3a]"
                    >
                      <option value="Under Processing">Under Processing</option>
                      <option value="Booked">Booked</option>
                      <option value="Do The Booking Payment">Do The Booking Payment</option>
                      <option value="Done">Done</option>
                      <option value="Not Available">Not Available</option>
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: ENQUIRIES */}
        {activeTab === "enquiries" && (
          <div className="space-y-4">
            {enquiries.length === 0 ? (
              <div className="glass-3d rounded-3xl p-12 text-center text-sm text-slate-500">
                No customer enquiries yet. Enquiries submitted on the Customer Website appear here
                automatically.
              </div>
            ) : (
              enquiries.map((enq) => (
                <div
                  key={enq.id}
                  className="glass-3d flex flex-col justify-between gap-4 rounded-3xl p-6 lg:flex-row lg:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-amber-100 px-2.5 py-1 font-mono text-xs font-bold text-amber-800">
                        {enq.enquiry_code}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {enq.product_name || "General Enquiry"}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-extrabold text-slate-900">
                      {enq.customer_name} • {enq.customer_phone}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {enq.customer_email}
                      {enq.city_state ? ` • ${enq.city_state}` : ""}
                    </p>
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-800">
                      {enq.message}
                    </p>
                  </div>

                  <select
                    value={enq.status}
                    onChange={(e) => updateEnquiryStatus(enq.id, e.target.value)}
                    className="self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0b6b3a] lg:self-center"
                  >
                    {["New", "Contacted", "Quoted", "Closed"].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              ))
            )}
          </div>
        )}
        {/* TAB 5: REGISTERED CUSTOMERS */}
        {activeTab === "customers" && (
          <div className="space-y-4">
            {customers.length === 0 ? (
              <div className="glass-3d rounded-3xl p-12 text-center text-sm text-slate-500">
                No customers have signed up yet. Customers who register on the Customer Website
                appear here automatically.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {customers.map((c) => {
                  const custEmail = c.email.toLowerCase();
                  const bookingCount = bookings.filter(
                    (b) => b.customer_email?.toLowerCase() === custEmail
                  ).length;
                  const enquiryCount = enquiries.filter(
                    (e) => e.customer_email?.toLowerCase() === custEmail
                  ).length;

                  return (
                    <div key={c.id} className="glass-3d rounded-3xl p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-lg font-extrabold text-slate-900">
                            {c.full_name}
                          </h3>
                          <p className="text-xs font-semibold text-[#21338e]">{c.email}</p>
                        </div>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          Customer
                        </span>
                      </div>

                      <div className="space-y-1 rounded-2xl bg-slate-50 p-3 text-xs text-slate-700">
                        <p>
                          <strong>Mobile:</strong> {c.phone || "Not provided"}
                        </p>
                        <p>
                          <strong>Address:</strong> {c.address || "Not provided"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          <strong>Joined:</strong>{" "}
                          {new Date(c.created_at).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="rounded-lg bg-[#21338e]/10 px-2.5 py-1 text-[#21338e]">
                          {bookingCount} {bookingCount === 1 ? "Booking" : "Bookings"}
                        </span>
                        <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-amber-800">
                          {enquiryCount} {enquiryCount === 1 ? "Enquiry" : "Enquiries"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ADD / EDIT PRODUCT MODAL */}
      {showProductForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-6 py-4 backdrop-blur-md">
              <h2 className="font-display text-xl font-extrabold text-slate-900">
                {editingId ? "Edit Product & Extra Details" : "Add New Product to Customer Website"}
              </h2>
              <button
                onClick={() => setShowProductForm(false)}
                className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-6 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Product Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Lodha Solar Water Pump 7.5HP"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0b6b3a]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Catalog Category *
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewCategoryMode(!newCategoryMode)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#21338e] hover:underline"
                    >
                      <FolderPlus className="h-3 w-3" />
                      {newCategoryMode ? "Pick Existing" : "+ New Catalog"}
                    </button>
                  </div>

                  {newCategoryMode ? (
                    <input
                      required
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Enter new catalog name (e.g. Solar Pumps)"
                      className="w-full rounded-xl border border-[#21338e] bg-blue-50/40 px-3.5 py-2.5 text-sm outline-none"
                    />
                  ) : (
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0b6b3a]"
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Rate (₹ INR) *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.rate}
                    onChange={(e) => setForm({ ...form, rate: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0b6b3a]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Horsepower / Power
                  </label>
                  <input
                    type="text"
                    value={form.horsepower}
                    onChange={(e) => setForm({ ...form, horsepower: e.target.value })}
                    placeholder="e.g. 50 HP"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0b6b3a]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Stock Status
                  </label>
                  <select
                    value={form.stock_status}
                    onChange={(e) => setForm({ ...form, stock_status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none"
                  >
                    <option value="In Stock">In Stock</option>
                    <option value="Limited Stock">Limited Stock</option>
                    <option value="Pre-Order">Pre-Order</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Warranty
                  </label>
                  <input
                    type="text"
                    value={form.warranty}
                    onChange={(e) => setForm({ ...form, warranty: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Highlight Badge (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.badge || ""}
                    onChange={(e) => setForm({ ...form, badge: e.target.value })}
                    placeholder="e.g. Bestseller, New Arrival"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>
              </div>

              {/* Product Image Upload or URL */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Product Image (Shown on Website &amp; 3D Cube)
                </label>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <img
                    src={form.image_url || "/images/lodha-logo.jpg"}
                    alt="Preview"
                    className="h-24 w-24 rounded-2xl border border-slate-200 bg-white object-contain p-1"
                  />
                  <div className="flex-1 space-y-2">
                    <input
                      type="text"
                      value={form.image_url}
                      onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                      placeholder="Image URL or /images/products/tractor.jpg"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#21338e]/30 bg-white px-3.5 py-2 text-xs font-bold text-[#21338e] hover:bg-blue-50">
                      <ImagePlus className="h-4 w-4" />
                      Upload Image from Computer
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description *
                </label>
                <textarea
                  required
                  rows={2}
                  value={form.short_description}
                  onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                  placeholder="Describe the machine features and benefits..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none"
                />
              </div>

              {/* Technical Specs */}
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                  Technical Specs
                </p>
                <div className="mb-3 flex flex-wrap gap-2">
                  {Object.entries(form.specs || {}).map(([k, v]) => (
                    <span
                      key={k}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs"
                    >
                      <strong>{k}:</strong> {v}
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...form.specs };
                          delete next[k];
                          setForm({ ...form, specs: next });
                        }}
                        className="text-rose-500"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSpecKey}
                    onChange={(e) => setNewSpecKey(e.target.value)}
                    placeholder="Spec name (e.g. Weight)"
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                  />
                  <input
                    type="text"
                    value={newSpecVal}
                    onChange={(e) => setNewSpecVal(e.target.value)}
                    placeholder="Value (e.g. 480 kg)"
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSpecKey.trim()) return;
                      setForm({
                        ...form,
                        specs: { ...form.specs, [newSpecKey.trim()]: newSpecVal.trim() },
                      });
                      setNewSpecKey("");
                      setNewSpecVal("");
                    }}
                    className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* EXTRA DETAILS BUILDER (TEXT DETAILS) */}
              <div className="rounded-2xl border border-[#0b6b3a]/30 bg-emerald-50/40 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#0b6b3a]">
                      Extra Product Detail Blocks
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Add custom text details shown on the live website &amp; booking form.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addExtraField}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0b6b3a] shadow-sm hover:bg-emerald-50"
                  >
                    <Type className="h-3.5 w-3.5" />
                    + Add Extra Text Detail
                  </button>
                </div>

                {(form.extra_fields || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No extra blocks added yet. Click &ldquo;+ Add Extra Text Detail&rdquo; above.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(form.extra_fields || []).map((field) => (
                      <div
                        key={field.id}
                        className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-[#0b6b3a]">
                            Text Detail
                          </span>
                          <button
                            type="button"
                            onClick={() => removeExtraField(field.id)}
                            className="text-xs font-semibold text-rose-600 hover:underline"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={field.label}
                            onChange={(e) =>
                              updateExtraField(field.id, { label: e.target.value })
                            }
                            placeholder="Label (e.g. Subsidy Info)"
                            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold outline-none"
                          />
                          <input
                            type="text"
                            value={field.value}
                            onChange={(e) =>
                              updateExtraField(field.id, { value: e.target.value })
                            }
                            placeholder="Text Value (e.g. Govt Subsidy Eligible)"
                            className="rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0b6b3a] to-[#21338e] px-6 py-2.5 text-xs font-bold text-white shadow-lg transition hover:brightness-110 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {savingProduct ? "Saving..." : "Save & Publish to Website"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
