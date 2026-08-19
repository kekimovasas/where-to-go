"use client";

import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Edit3,
  Loader2,
  LogOut,
  Plus,
  Search,
  Trash2,
  X
} from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type AdminEventRow = {
  id: string;
  title: string | null;
  description: string | null;
  category: string | null;
  place_id: string | null;
  location: string | null;
  event_date: string | null;
  price: string | null;
  more_url: string | null;
  image_url: string | null;
  created_at?: string | null;
};

type CategoryRow = {
  id: string;
  name: string | null;
  type: string | null;
  is_active: boolean | null;
  sort_order?: number | null;
};

type PlaceRow = {
  id: string;
  title: string | null;
  description: string | null;
  address: string | null;
  category: string | null;
  image_url: string | null;
  website: string | null;
  phone: string | null;
  working_hours: string | null;
};

type EventsApiResponse = {
  data?: AdminEventRow[];
  error?: string;
};

type CategoriesApiResponse = {
  data?: CategoryRow[];
  error?: string;
};

type EventOccurrence = {
  event_date: string;
  start_time: string;
};

type EventFormState = {
  title: string;
  description: string;
  category: string;
  place_id: string;
  location: string;
  occurrences: EventOccurrence[];
  price: string;
  more_url: string;
  image_url: string;
};

type ScreenMode = "list" | "create" | "edit";

const emptyForm: EventFormState = {
  title: "",
  description: "",
  category: "",
  place_id: "",
  location: "",
  occurrences: [{ event_date: "", start_time: "" }],
  price: "",
  more_url: "",
  image_url: ""
};

function eventToForm(event: AdminEventRow): EventFormState {
  return {
    title: event.title ?? "",
    description: event.description ?? "",
    category: event.category ?? "",
    place_id: event.place_id ?? "",
    location: event.location ?? "",
    occurrences: [
      {
        event_date: normalizeDateInput(event.event_date),
        start_time: normalizeTimeFromDateTime(event.event_date)
      }
    ],
    price: event.price ?? "",
    more_url: event.more_url ?? "",
    image_url: event.image_url ?? ""
  };
}

function normalizeDateInput(value: string | null) {
  if (!value) {
    return "";
  }

  return value.slice(0, 10);
}

function normalizeTimeInput(value: string | null) {
  if (!value) {
    return "";
  }

  return value.slice(0, 5);
}

function normalizeTimeFromDateTime(value: string | null) {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    const timeMatch = value.match(/T(\d{2}:\d{2})/);
    return timeMatch?.[1] ?? "";
  }

  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}

function buildEventDateTime(occurrence: EventOccurrence) {
  if (!occurrence.event_date) {
    return null;
  }

  const time = occurrence.start_time || "00:00";
  const date = new Date(`${occurrence.event_date}T${time}:00`);

  if (Number.isNaN(date.getTime())) {
    return occurrence.event_date;
  }

  return date.toISOString();
}

function formatDate(value: string | null) {
  if (!value) {
    return "Дата не указана";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(date);
}

function formatEventDateTime(event: AdminEventRow) {
  const date = formatDate(event.event_date);
  const time = normalizeTimeFromDateTime(event.event_date);

  if (!time) {
    return date;
  }

  return `${date}, ${time}`;
}

function normalizeCategoryName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function normalizeTextValue(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function getUniqueSortedEventCategories(categories: CategoryRow[]) {
  const names = new Map<string, string>();

  for (const category of categories) {
    if (category.is_active === false) {
      continue;
    }

    if (category.type && category.type !== "event") {
      continue;
    }

    const name = category.name?.trim();

    if (!name) {
      continue;
    }

    const key = normalizeCategoryName(name);

    if (!names.has(key)) {
      names.set(key, name);
    }
  }

  return Array.from(names.values()).sort((a, b) =>
    a.localeCompare(b, "ru", { sensitivity: "base" })
  );
}

function getUniqueSortedPlaces(places: PlaceRow[]) {
  const uniquePlaces = new Map<string, PlaceRow>();

  for (const place of places) {
    const title = place.title?.trim();

    if (!title) {
      continue;
    }

    const key = `${normalizeTextValue(title)}|${normalizeTextValue(place.address ?? "")}`;

    if (!uniquePlaces.has(key)) {
      uniquePlaces.set(key, { ...place, title });
    }
  }

  return Array.from(uniquePlaces.values()).sort((a, b) =>
    (a.title ?? "").localeCompare(b.title ?? "", "ru", { sensitivity: "base" })
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <AdminShell>
          <div className="flex min-h-screen items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-coral" />
          </div>
        </AdminShell>
      }
    >
      <AdminPageContent />
    </Suspense>
  );
}

function AdminPageContent() {
  const searchParams = useSearchParams();
  const isPreview =
    process.env.NODE_ENV === "development" && searchParams.get("preview") === "1";

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  const [events, setEvents] = useState<AdminEventRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [places, setPlaces] = useState<PlaceRow[]>([]);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<ScreenMode>("list");
  const [editingEvent, setEditingEvent] = useState<AdminEventRow | null>(null);
  const [form, setForm] = useState<EventFormState>(emptyForm);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [dataError, setDataError] = useState("");

  const isAuthenticated = Boolean(authUser) || isPreview;

  useEffect(() => {
    if (isPreview) {
      setIsAuthLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth.getUser().then(({ data }) => {
      if (isMounted) {
        setAuthUser(data.user ?? null);
        setIsAuthLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user ?? null);
      setIsAuthLoading(false);
    });

    return () => {
      isMounted = false;
      listener.subscription.unsubscribe();
    };
  }, [isPreview]);

  useEffect(() => {
    if (isAuthenticated) {
      void loadAdminData();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isPreview) {
      return;
    }

    const previewMode = searchParams.get("mode");

    if (previewMode === "new") {
      openCreateForm();
    }

    if (previewMode === "edit" && events[0]) {
      openEditForm(events[0]);
    }
  }, [events, isPreview, searchParams]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return events;
    }

    return events.filter((event) =>
      (event.title ?? "").toLowerCase().includes(query)
    );
  }, [events, search]);

  const eventCategories = useMemo(() => {
    return getUniqueSortedEventCategories(categories);
  }, [categories]);

  const sortedPlaces = useMemo(() => {
    return getUniqueSortedPlaces(places);
  }, [places]);

  async function handleSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError("");
    setIsAuthLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      setAuthError(error.message);
      setIsAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setAuthUser(null);
    setMode("list");
  }

  async function loadAdminData() {
    setIsDataLoading(true);
    setDataError("");

    const [eventsResponse, categoriesResponse, placesResponse] = await Promise.all([
      fetch("/api/events", { cache: "no-store" }),
      fetch("/api/categories", { cache: "no-store" }),
      supabase
        .from("places")
        .select("id, title, description, address, category, image_url, website, phone, working_hours")
        .order("title", { ascending: true })
    ]);

    if (!eventsResponse.ok) {
      const errorText = await eventsResponse.text();
      console.error("[Admin] Events request failed:", {
        status: eventsResponse.status,
        body: errorText
      });
      setDataError(errorText || "Не удалось загрузить мероприятия");
    } else {
      const eventsPayload = (await eventsResponse.json()) as EventsApiResponse;

      if (eventsPayload.error) {
        console.error("[Admin] Events query error:", eventsPayload.error);
        setDataError(eventsPayload.error);
      } else {
        const nextEvents = eventsPayload.data ?? [];
        console.log("[Admin] Events loaded:", nextEvents.length);
        setEvents(nextEvents);
      }
    }

    if (!categoriesResponse.ok) {
      const errorText = await categoriesResponse.text();
      console.error("[Admin] Categories request failed:", {
        status: categoriesResponse.status,
        body: errorText
      });
    } else {
      const categoriesPayload = (await categoriesResponse.json()) as CategoriesApiResponse;

      if (categoriesPayload.error) {
        console.error("[Admin] Categories query error:", categoriesPayload.error);
      } else {
        const nextCategories = categoriesPayload.data ?? [];
        console.log(
          "[Admin] Categories loaded:",
          getUniqueSortedEventCategories(nextCategories).length
        );
        setCategories(nextCategories);
      }
    }

    if (!placesResponse.error) {
      setPlaces((placesResponse.data ?? []) as PlaceRow[]);
    }

    setIsDataLoading(false);
  }

  function updateForm<Key extends keyof EventFormState>(
    key: Key,
    value: EventFormState[Key]
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openCreateForm() {
    setEditingEvent(null);
    setForm(emptyForm);
    setNotice("");
    setDataError("");
    setMode("create");
  }

  function openEditForm(event: AdminEventRow) {
    setEditingEvent(event);
    setForm(eventToForm(event));
    setNotice("");
    setDataError("");
    setMode("edit");
  }

  function closeForm() {
    setEditingEvent(null);
    setForm(emptyForm);
    setMode("list");
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setDataError("");
    setNotice("");

    const basePayload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      category: form.category || null,
      place_id: form.place_id || null,
      location: form.place_id ? null : form.location.trim() || null,
      price: form.price.trim() || null,
      more_url: form.more_url.trim() || null,
      image_url: form.image_url.trim() || null
    };

    const occurrences = (form.occurrences.length
      ? form.occurrences
      : emptyForm.occurrences
    ).map((occurrence) => ({
      event_date: buildEventDateTime(occurrence)
    }));

    if (mode === "edit" && editingEvent) {
      const [firstOccurrence, ...extraOccurrences] = occurrences;
      const updateResponse = await supabase
        .from("events")
        .update({
          ...basePayload,
          event_date: firstOccurrence?.event_date ?? null
        })
        .eq("id", editingEvent.id)
        .select("*")
        .single();

      if (updateResponse.error) {
        setDataError(updateResponse.error.message);
        setIsSaving(false);
        return;
      }

      if (extraOccurrences.length) {
        const insertResponse = await supabase
          .from("events")
          .insert(
            extraOccurrences.map((occurrence) => ({
              ...basePayload,
              event_date: occurrence.event_date
            }))
          )
          .select("*");

        if (insertResponse.error) {
          setDataError(insertResponse.error.message);
          setIsSaving(false);
          return;
        }
      }
    } else {
      const insertResponse = await supabase
        .from("events")
        .insert(
          occurrences.map((occurrence) => ({
            ...basePayload,
            event_date: occurrence.event_date
          }))
        )
        .select("*");

      if (insertResponse.error) {
        setDataError(insertResponse.error.message);
        setIsSaving(false);
        return;
      }
    }

    setNotice(
      mode === "edit"
        ? "Мероприятие обновлено"
        : occurrences.length > 1
          ? `Создано мероприятий: ${occurrences.length}`
          : "Мероприятие создано"
    );
    await loadAdminData();
    setIsSaving(false);
    setMode("list");
  }

  function updateOccurrence(index: number, value: EventOccurrence) {
    setForm((current) => ({
      ...current,
      occurrences: current.occurrences.map((occurrence, occurrenceIndex) =>
        occurrenceIndex === index ? value : occurrence
      )
    }));
  }

  function addOccurrence() {
    setForm((current) => ({
      ...current,
      occurrences: [
        ...current.occurrences,
        { event_date: "", start_time: "" }
      ]
    }));
  }

  function removeOccurrence(index: number) {
    setForm((current) => {
      const occurrences = current.occurrences.filter(
        (_occurrence, occurrenceIndex) => occurrenceIndex !== index
      );

      return {
        ...current,
        occurrences: occurrences.length
          ? occurrences
          : [{ event_date: "", start_time: "" }]
      };
    });
  }

  async function createCategory(name: string) {
    const nextName = name.trim().replace(/\s+/g, " ");

    if (!nextName) {
      throw new Error("Введите название категории");
    }

    const existingName = eventCategories.find(
      (category) => normalizeCategoryName(category) === normalizeCategoryName(nextName)
    );

    if (existingName) {
      updateForm("category", existingName);
      return existingName;
    }

    const insertResponse = await supabase
      .from("categories")
      .insert({
        name: nextName,
        type: "event",
        is_active: true
      })
      .select("*")
      .single();

    if (insertResponse.error) {
      console.error("[Admin] Category creation error:", insertResponse.error);
      throw new Error(insertResponse.error.message);
    }

    const createdCategory = insertResponse.data as CategoryRow;
    setCategories((current) => [...current, createdCategory]);
    updateForm("category", nextName);
    console.log("[Admin] Category created:", nextName);

    return nextName;
  }

  async function createPlace(payload: Omit<PlaceRow, "id">) {
    const nextTitle = payload.title?.trim().replace(/\s+/g, " ") ?? "";

    if (!nextTitle) {
      throw new Error("Введите название локации");
    }

    const insertResponse = await supabase
      .from("places")
      .insert({
        title: nextTitle,
        description: payload.description?.trim() || null,
        address: payload.address?.trim() || null,
        category: payload.category?.trim() || null,
        image_url: payload.image_url?.trim() || null,
        website: payload.website?.trim() || null,
        phone: payload.phone?.trim() || null,
        working_hours: payload.working_hours?.trim() || null
      })
      .select("*")
      .single();

    if (insertResponse.error) {
      console.error("[Admin] Place creation error:", insertResponse.error);
      throw new Error(insertResponse.error.message);
    }

    const createdPlace = insertResponse.data as PlaceRow;
    setPlaces((current) => getUniqueSortedPlaces([...current, createdPlace]));
    updateForm("place_id", createdPlace.id);
    updateForm("location", "");
    console.log("[Admin] Place created:", createdPlace.title);

    return createdPlace;
  }

  async function handleDelete(event: AdminEventRow) {
    const confirmed = window.confirm(
      `Удалить мероприятие «${event.title ?? "Без названия"}»?`
    );

    if (!confirmed) {
      return;
    }

    setDataError("");
    setNotice("");

    const { error } = await supabase.from("events").delete().eq("id", event.id);

    if (error) {
      setDataError(error.message);
      return;
    }

    setNotice("Мероприятие удалено");
    await loadAdminData();
  }

  if (isAuthLoading) {
    return (
      <AdminShell>
        <div className="flex min-h-[520px] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-coral" />
        </div>
      </AdminShell>
    );
  }

  if (!isAuthenticated) {
    return (
      <AdminShell compact>
        <section className="mx-auto flex min-h-[620px] w-full max-w-md items-center px-5 py-12">
          <div className="w-full rounded-[28px] border border-white/70 bg-white/85 p-7 shadow-soft backdrop-blur">
            <div className="mb-8">
              <p className="text-xs font-bold uppercase tracking-[0.26em] text-coral">
                Повод.
              </p>
              <h1 className="mt-4 text-3xl font-black text-ink">
                Вход в панель администратора
              </h1>
            </div>

            <form className="space-y-4" onSubmit={handleSignIn}>
              <AdminField label="Email">
                <input
                  className="admin-input"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="admin@example.com"
                  required
                />
              </AdminField>
              <AdminField label="Пароль">
                <input
                  className="admin-input"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Введите пароль"
                  required
                />
              </AdminField>

              {authError ? <AdminAlert tone="error">{authError}</AdminAlert> : null}

              <button className="admin-primary-button w-full" type="submit">
                Войти
              </button>
            </form>
          </div>
        </section>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        <header className="mb-8 flex flex-col gap-5 rounded-[30px] border border-white/70 bg-white/80 p-6 shadow-soft backdrop-blur md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-coral">
              Повод.
            </p>
            <h1 className="mt-3 text-3xl font-black text-ink md:text-4xl">
              Панель администратора
            </h1>
            <p className="mt-2 text-sm text-graphite/60">
              Первый этап: управление мероприятиями.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className="admin-secondary-button" onClick={() => void loadAdminData()}>
              Обновить
            </button>
            {!isPreview ? (
              <button className="admin-ghost-button" onClick={() => void handleSignOut()}>
                <LogOut className="h-4 w-4" />
                Выйти
              </button>
            ) : null}
          </div>
        </header>

        {notice ? <AdminAlert tone="success">{notice}</AdminAlert> : null}
        {dataError ? <AdminAlert tone="error">{dataError}</AdminAlert> : null}

        {mode === "list" ? (
          <section className="rounded-[28px] border border-white/70 bg-white/90 p-5 shadow-soft">
            <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-2xl font-black text-ink">События</h2>
                <p className="mt-1 text-sm text-graphite/60">
                  Создание, публикация и базовое редактирование мероприятий.
                </p>
              </div>
              <button className="admin-primary-button" onClick={openCreateForm}>
                <Plus className="h-4 w-4" />
                Добавить мероприятие
              </button>
            </div>

            <label className="mb-5 flex items-center gap-3 rounded-2xl border border-[#eaded7] bg-[#fbf8f4] px-4 py-3 text-sm text-graphite/55">
              <Search className="h-4 w-4 text-coral" />
              <input
                className="w-full bg-transparent text-ink outline-none placeholder:text-graphite/40"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Поиск по названию"
              />
            </label>

            {isDataLoading ? (
              <div className="flex h-52 items-center justify-center">
                <Loader2 className="h-7 w-7 animate-spin text-coral" />
              </div>
            ) : (
              <EventsTable
                events={filteredEvents}
                onEdit={openEditForm}
                onDelete={(event) => void handleDelete(event)}
              />
            )}
          </section>
        ) : (
          <EventForm
            mode={mode}
            form={form}
            categories={eventCategories}
            places={sortedPlaces}
            isSaving={isSaving}
            onCancel={closeForm}
            onSubmit={(event) => void handleSave(event)}
            onChange={updateForm}
            onOccurrenceChange={updateOccurrence}
            onOccurrenceAdd={addOccurrence}
            onOccurrenceRemove={removeOccurrence}
            onCategoryCreate={(name) => createCategory(name)}
            onPlaceCreate={(payload) => createPlace(payload)}
          />
        )}
      </div>
    </AdminShell>
  );
}

function AdminShell({
  children,
  compact = false
}: {
  children: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <main
      className={`min-h-screen bg-[radial-gradient(circle_at_12%_0%,rgba(243,182,166,0.26),transparent_30%),linear-gradient(135deg,#f8f1e9_0%,#edf1e9_48%,#f7ede8_100%)] ${
        compact ? "" : "pb-12"
      }`}
    >
      {children}
    </main>
  );
}

function AdminField({
  label,
  children
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-bold uppercase tracking-[0.18em] text-graphite/50">
        {label}
      </span>
      {children}
    </label>
  );
}

function AdminAlert({
  children,
  tone
}: {
  children: React.ReactNode;
  tone: "error" | "success";
}) {
  return (
    <div
      className={`mb-5 rounded-2xl border px-4 py-3 text-sm ${
        tone === "error"
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-emerald-200 bg-emerald-50 text-emerald-700"
      }`}
    >
      {children}
    </div>
  );
}

function EventsTable({
  events,
  onEdit,
  onDelete
}: {
  events: AdminEventRow[];
  onEdit: (event: AdminEventRow) => void;
  onDelete: (event: AdminEventRow) => void;
}) {
  if (events.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-[#dbcac1] bg-[#fbf8f4] px-6 py-16 text-center">
        <CalendarDays className="mx-auto h-10 w-10 text-coral" />
        <h3 className="mt-4 text-lg font-black text-ink">Мероприятий пока нет</h3>
        <p className="mt-2 text-sm text-graphite/55">
          Добавьте первое событие, чтобы оно появилось в панели.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-[#eaded7]">
      <div className="hidden grid-cols-[1.6fr_0.9fr_0.6fr] gap-4 bg-[#fbf8f4] px-5 py-4 text-xs font-bold uppercase tracking-[0.14em] text-graphite/45 md:grid">
        <span>Название</span>
        <span>Дата</span>
        <span className="text-right">Действия</span>
      </div>
      <div className="divide-y divide-[#eaded7] bg-white">
        {events.map((event) => (
          <article
            className="grid gap-4 px-5 py-4 md:grid-cols-[1.6fr_0.9fr_0.6fr] md:items-center"
            key={event.id}
          >
            <div>
              <h3 className="font-bold text-ink">{event.title ?? "Без названия"}</h3>
              <p className="mt-1 text-sm text-graphite/55">
                {event.category || "Категория не указана"}
              </p>
            </div>
            <div className="text-sm font-semibold text-graphite/75">
              {formatEventDateTime(event)}
            </div>
            <div className="flex justify-start gap-2 md:justify-end">
              <button
                className="admin-icon-button"
                onClick={() => onEdit(event)}
                title="Редактировать"
              >
                <Edit3 className="h-4 w-4" />
              </button>
              <button
                className="admin-icon-button text-red-600 hover:border-red-200 hover:bg-red-50"
                onClick={() => onDelete(event)}
                title="Удалить"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function EventForm({
  mode,
  form,
  categories,
  places,
  isSaving,
  onCancel,
  onSubmit,
  onChange,
  onOccurrenceChange,
  onOccurrenceAdd,
  onOccurrenceRemove,
  onCategoryCreate,
  onPlaceCreate
}: {
  mode: ScreenMode;
  form: EventFormState;
  categories: string[];
  places: PlaceRow[];
  isSaving: boolean;
  onCancel: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onChange: <Key extends keyof EventFormState>(
    key: Key,
    value: EventFormState[Key]
  ) => void;
  onOccurrenceChange: (index: number, value: EventOccurrence) => void;
  onOccurrenceAdd: () => void;
  onOccurrenceRemove: (index: number) => void;
  onCategoryCreate: (name: string) => Promise<string>;
  onPlaceCreate: (payload: Omit<PlaceRow, "id">) => Promise<PlaceRow>;
}) {
  const visibleCategories =
    form.category && !categories.includes(form.category)
      ? [form.category, ...categories]
      : categories;

  return (
    <section className="rounded-[28px] border border-white/70 bg-white/90 p-5 shadow-soft md:p-7">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-black text-ink">
            {mode === "edit" ? "Редактировать мероприятие" : "Добавить мероприятие"}
          </h2>
          <p className="mt-1 text-sm text-graphite/60">
            Единая форма для создания и обновления события.
          </p>
        </div>
        <button className="admin-ghost-button" onClick={onCancel} type="button">
          <X className="h-4 w-4" />
          Закрыть
        </button>
      </div>

      <form className="grid gap-5" onSubmit={onSubmit}>
        <div className="grid gap-5 md:grid-cols-2">
          <AdminField label="Название">
            <input
              className="admin-input"
              value={form.title}
              onChange={(event) => onChange("title", event.target.value)}
              placeholder="Джазовый вечер"
              required
            />
          </AdminField>

          <AdminField label="Категория">
            <CategorySearchSelect
              categories={visibleCategories}
              value={form.category}
              onChange={(category) => onChange("category", category)}
              onCreate={onCategoryCreate}
            />
          </AdminField>
        </div>

        <AdminField label="Описание">
          <textarea
            className="admin-input min-h-32 resize-y"
            value={form.description}
            onChange={(event) => onChange("description", event.target.value)}
            placeholder="Короткое описание мероприятия"
          />
        </AdminField>

        <div className="grid gap-5 md:grid-cols-2">
          <AdminField label="Локация">
            <PlaceSearchSelect
              places={places}
              selectedPlaceId={form.place_id}
              customLocation={form.location}
              onPlaceChange={(place) => {
                onChange("place_id", place.id);
                onChange("location", "");
              }}
              onCustomLocation={(location) => {
                onChange("place_id", "");
                onChange("location", location);
              }}
              onCreate={onPlaceCreate}
            />
          </AdminField>

          <AdminField label="Цена">
            <input
              className="admin-input"
              value={form.price}
              onChange={(event) => onChange("price", event.target.value)}
              placeholder="от 800 ₽"
            />
          </AdminField>
        </div>

        <div className="rounded-3xl border border-[#eaded7] bg-[#fbf8f4] p-4">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-black text-ink">Даты и время</h3>
              <p className="mt-1 text-xs text-graphite/55">
                Для повторяющегося события добавьте все нужные даты.
              </p>
            </div>
            <button
              className="admin-secondary-button"
              onClick={onOccurrenceAdd}
              type="button"
            >
              <Plus className="h-4 w-4" />
              Добавить ещё дату и время
            </button>
          </div>

          <div className="grid gap-3">
            {form.occurrences.map((occurrence, index) => (
              <div
                className="grid gap-3 rounded-2xl border border-[#eaded7] bg-white p-3 md:grid-cols-[1fr_1fr_auto] md:items-end"
                key={index}
              >
                <AdminField label="Дата">
                  <input
                    className="admin-input"
                    type="date"
                    value={occurrence.event_date}
                    onChange={(event) =>
                      onOccurrenceChange(index, {
                        ...occurrence,
                        event_date: event.target.value
                      })
                    }
                  />
                </AdminField>

                <AdminField label="Время начала">
                  <input
                    className="admin-input"
                    type="time"
                    value={occurrence.start_time}
                    onChange={(event) =>
                      onOccurrenceChange(index, {
                        ...occurrence,
                        start_time: event.target.value
                      })
                    }
                  />
                </AdminField>

                <button
                  className="admin-icon-button text-red-600 hover:border-red-200 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:translate-y-0"
                  disabled={form.occurrences.length === 1}
                  onClick={() => onOccurrenceRemove(index)}
                  title="Удалить дату"
                  type="button"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <AdminField label="Ссылка «Подробнее»">
            <input
              className="admin-input"
              type="url"
              value={form.more_url}
              onChange={(event) => onChange("more_url", event.target.value)}
              placeholder="https://..."
            />
          </AdminField>

          <AdminField label="Изображение">
            <input
              className="admin-input"
              type="url"
              value={form.image_url}
              onChange={(event) => onChange("image_url", event.target.value)}
              placeholder="https://..."
            />
          </AdminField>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-[#eaded7] pt-5 sm:flex-row sm:justify-end">
          <button className="admin-secondary-button" onClick={onCancel} type="button">
            Отмена
          </button>
          <button className="admin-primary-button" type="submit" disabled={isSaving}>
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            Сохранить
          </button>
        </div>
      </form>
    </section>
  );
}

function formatPlaceTitle(place: PlaceRow) {
  return place.title?.trim() || "Без названия";
}

function formatPlaceSubtitle(place: PlaceRow) {
  return place.address?.trim() || "Адрес не указан";
}

function PlaceSearchSelect({
  places,
  selectedPlaceId,
  customLocation,
  onPlaceChange,
  onCustomLocation,
  onCreate
}: {
  places: PlaceRow[];
  selectedPlaceId: string;
  customLocation: string;
  onPlaceChange: (place: PlaceRow) => void;
  onCustomLocation: (location: string) => void;
  onCreate: (payload: Omit<PlaceRow, "id">) => Promise<PlaceRow>;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customError, setCustomError] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createError, setCreateError] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [newPlace, setNewPlace] = useState<Omit<PlaceRow, "id">>({
    title: "",
    description: "",
    address: "",
    category: "",
    image_url: "",
    website: "",
    phone: "",
    working_hours: ""
  });

  const selectedPlace = places.find((place) => place.id === selectedPlaceId);

  const filteredPlaces = useMemo(() => {
    const normalizedQuery = normalizeTextValue(query);

    if (!normalizedQuery) {
      return places;
    }

    return places.filter((place) => {
      const searchableValue = `${place.title ?? ""} ${place.address ?? ""}`;
      return normalizeTextValue(searchableValue).includes(normalizedQuery);
    });
  }, [places, query]);

  function openCustomLocationModal() {
    setCustomName(query || customLocation || "");
    setCustomError("");
    setIsCustomOpen(true);
  }

  function openCreatePlaceModal() {
    setNewPlace({
      title: query,
      description: "",
      address: "",
      category: "",
      image_url: "",
      website: "",
      phone: "",
      working_hours: ""
    });
    setCreateError("");
    setIsCreateOpen(true);
  }

  function handleCustomLocation() {
    const nextName = customName.trim().replace(/\s+/g, " ");

    if (!nextName) {
      setCustomError("Введите название локации");
      return;
    }

    onCustomLocation(nextName);
    setQuery("");
    setIsOpen(false);
    setIsCustomOpen(false);
  }

  async function handleCreatePlace() {
    setCreateError("");
    setIsCreating(true);

    try {
      const createdPlace = await onCreate(newPlace);
      onPlaceChange(createdPlace);
      setQuery("");
      setIsOpen(false);
      setIsCreateOpen(false);
      setNewPlace({
        title: "",
        description: "",
        address: "",
        category: "",
        image_url: "",
        website: "",
        phone: "",
        working_hours: ""
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Не удалось создать локацию";
      setCreateError(message);
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="relative">
      <button
        className="admin-input flex items-center justify-between text-left"
        onClick={() => setIsOpen((current) => !current)}
        type="button"
      >
        <span className="min-w-0">
          {selectedPlace ? (
            <span className="block">
              <span className="block truncate text-ink">{formatPlaceTitle(selectedPlace)}</span>
              <span className="mt-0.5 block truncate text-xs font-medium text-graphite/45">
                {formatPlaceSubtitle(selectedPlace)}
              </span>
            </span>
          ) : customLocation ? (
            <span className="block">
              <span className="block truncate text-ink">{customLocation}</span>
              <span className="mt-0.5 block truncate text-xs font-medium text-graphite/45">
                Своё название для этого мероприятия
              </span>
            </span>
          ) : (
            <span className="text-graphite/40">Выберите локацию</span>
          )}
        </span>
        <ChevronDown
          className={`ml-3 h-4 w-4 shrink-0 text-graphite/45 transition ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen ? (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-3xl border border-[#eaded7] bg-white shadow-soft">
          <div className="border-b border-[#eaded7] p-3">
            <label className="flex items-center gap-2 rounded-2xl bg-[#fbf8f4] px-3 py-2">
              <Search className="h-4 w-4 text-coral" />
              <input
                className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-graphite/40"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Поиск локации"
              />
            </label>
          </div>

          <div className="max-h-64 overflow-y-auto p-2">
            {filteredPlaces.length ? (
              filteredPlaces.map((place) => (
                <button
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-[#fbf8f4] ${
                    selectedPlaceId === place.id ? "bg-[#f8ebe6] text-coral" : "text-ink"
                  }`}
                  key={place.id}
                  onClick={() => {
                    onPlaceChange(place);
                    setQuery("");
                    setIsOpen(false);
                  }}
                  type="button"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-black">
                      {formatPlaceTitle(place)}
                    </span>
                    <span className="mt-0.5 block truncate text-xs font-medium text-graphite/45">
                      {formatPlaceSubtitle(place)}
                    </span>
                  </span>
                  {selectedPlaceId === place.id ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : null}
                </button>
              ))
            ) : (
              <div className="px-3 py-5 text-center text-sm text-graphite/55">
                Локация не найдена
              </div>
            )}
          </div>

          <div className="grid gap-1 border-t border-[#eaded7] p-2">
            <button
              className="flex w-full items-center gap-2 rounded-2xl px-3 py-3 text-sm font-black text-ink transition hover:bg-[#fbf8f4]"
              onClick={openCustomLocationModal}
              type="button"
            >
              <Edit3 className="h-4 w-4 text-coral" />
              Использовать своё название
            </button>
            <button
              className="flex w-full items-center gap-2 rounded-2xl px-3 py-3 text-sm font-black text-coral transition hover:bg-[#fbf8f4]"
              onClick={openCreatePlaceModal}
              type="button"
            >
              <Plus className="h-4 w-4" />
              Создать новую локацию
            </button>
          </div>
        </div>
      ) : null}

      {isCustomOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[28px] border border-white/70 bg-white p-6 shadow-soft">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-black text-ink">
                  Использовать своё название
                </h3>
                <p className="mt-1 text-sm text-graphite/55">
                  Название сохранится только в этом мероприятии.
                </p>
              </div>
              <button
                className="admin-icon-button"
                onClick={() => setIsCustomOpen(false)}
                type="button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <AdminField label="Название локации">
                <input
                  className="admin-input"
                  value={customName}
                  onChange={(event) => setCustomName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleCustomLocation();
                    }
                  }}
                  placeholder="Например, Дом печати"
                  required
                />
              </AdminField>

              {customError ? <AdminAlert tone="error">{customError}</AdminAlert> : null}

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  className="admin-secondary-button"
                  onClick={() => setIsCustomOpen(false)}
                  type="button"
                >
                  Отмена
                </button>
                <button
                  className="admin-primary-button"
                  onClick={handleCustomLocation}
                  type="button"
                >
                  Выбрать название
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isCreateOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/25 px-4 py-8 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-[28px] border border-white/70 bg-white p-6 shadow-soft">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-black text-ink">
                  Новая локация
                </h3>
                <p className="mt-1 text-sm text-graphite/55">
                  Локация сохранится в справочник и сразу выберется в форме.
                </p>
              </div>
              <button
                className="admin-icon-button"
                onClick={() => setIsCreateOpen(false)}
                type="button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-4">
              <div className="grid gap-4 md:grid-cols-2">
                <AdminField label="Название локации">
                  <input
                    className="admin-input"
                    value={newPlace.title ?? ""}
                    onChange={(event) =>
                      setNewPlace((current) => ({ ...current, title: event.target.value }))
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                      }
                    }}
                    placeholder="Например, Ремезов"
                    required
                  />
                </AdminField>
                <AdminField label="Категория">
                  <input
                    className="admin-input"
                    value={newPlace.category ?? ""}
                    onChange={(event) =>
                      setNewPlace((current) => ({ ...current, category: event.target.value }))
                    }
                    placeholder="Например, Рестораны"
                  />
                </AdminField>
              </div>

              <AdminField label="Адрес">
                <input
                  className="admin-input"
                  value={newPlace.address ?? ""}
                  onChange={(event) =>
                    setNewPlace((current) => ({ ...current, address: event.target.value }))
                  }
                  placeholder="ул. Грибоедова, 6"
                />
              </AdminField>

              <AdminField label="Описание">
                <textarea
                  className="admin-input min-h-28 resize-y"
                  value={newPlace.description ?? ""}
                  onChange={(event) =>
                    setNewPlace((current) => ({ ...current, description: event.target.value }))
                  }
                  placeholder="Коротко о локации"
                />
              </AdminField>

              <div className="grid gap-4 md:grid-cols-2">
                <AdminField label="Изображение">
                  <input
                    className="admin-input"
                    type="url"
                    value={newPlace.image_url ?? ""}
                    onChange={(event) =>
                      setNewPlace((current) => ({ ...current, image_url: event.target.value }))
                    }
                    placeholder="https://..."
                  />
                </AdminField>
                <AdminField label="Сайт">
                  <input
                    className="admin-input"
                    type="url"
                    value={newPlace.website ?? ""}
                    onChange={(event) =>
                      setNewPlace((current) => ({ ...current, website: event.target.value }))
                    }
                    placeholder="https://..."
                  />
                </AdminField>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <AdminField label="Телефон">
                  <input
                    className="admin-input"
                    value={newPlace.phone ?? ""}
                    onChange={(event) =>
                      setNewPlace((current) => ({ ...current, phone: event.target.value }))
                    }
                    placeholder="+7..."
                  />
                </AdminField>
                <AdminField label="Часы работы">
                  <input
                    className="admin-input"
                    value={newPlace.working_hours ?? ""}
                    onChange={(event) =>
                      setNewPlace((current) => ({ ...current, working_hours: event.target.value }))
                    }
                    placeholder="ежедневно 10:00-22:00"
                  />
                </AdminField>
              </div>

              {createError ? <AdminAlert tone="error">{createError}</AdminAlert> : null}

              <div className="flex flex-col-reverse gap-3 border-t border-[#eaded7] pt-5 sm:flex-row sm:justify-end">
                <button
                  className="admin-secondary-button"
                  onClick={() => setIsCreateOpen(false)}
                  type="button"
                >
                  Отмена
                </button>
                <button
                  className="admin-primary-button"
                  disabled={isCreating}
                  onClick={() => void handleCreatePlace()}
                  type="button"
                >
                  {isCreating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Создать локацию
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CategorySearchSelect({
  categories,
  value,
  onChange,
  onCreate
}: {
  categories: string[];
  value: string;
  onChange: (value: string) => void;
  onCreate: (name: string) => Promise<string>;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [createError, setCreateError] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const filteredCategories = useMemo(() => {
    const normalizedQuery = normalizeCategoryName(query);

    if (!normalizedQuery) {
      return categories;
    }

    return categories.filter((category) =>
      normalizeCategoryName(category).includes(normalizedQuery)
    );
  }, [categories, query]);

  async function handleCreateCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError("");
    setIsCreating(true);

    try {
      const createdName = await onCreate(newCategoryName);
      setNewCategoryName("");
      setQuery("");
      setIsOpen(false);
      setIsCreateOpen(false);
      onChange(createdName);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Не удалось создать категорию";
      setCreateError(message);
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="relative">
      <button
        className="admin-input flex items-center justify-between text-left"
        onClick={() => setIsOpen((current) => !current)}
        type="button"
      >
        <span className={value ? "text-ink" : "text-graphite/40"}>
          {value || "Выберите категорию"}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-graphite/45 transition ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen ? (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-3xl border border-[#eaded7] bg-white shadow-soft">
          <div className="border-b border-[#eaded7] p-3">
            <label className="flex items-center gap-2 rounded-2xl bg-[#fbf8f4] px-3 py-2">
              <Search className="h-4 w-4 text-coral" />
              <input
                className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-graphite/40"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Поиск категории"
              />
            </label>
          </div>

          <div className="max-h-60 overflow-y-auto p-2">
            {filteredCategories.length ? (
              filteredCategories.map((category) => (
                <button
                  className={`flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left text-sm font-bold transition hover:bg-[#fbf8f4] ${
                    value === category ? "bg-[#f8ebe6] text-coral" : "text-ink"
                  }`}
                  key={category}
                  onClick={() => {
                    onChange(category);
                    setQuery("");
                    setIsOpen(false);
                  }}
                  type="button"
                >
                  {category}
                  {value === category ? <CheckCircle2 className="h-4 w-4" /> : null}
                </button>
              ))
            ) : (
              <div className="px-3 py-5 text-center text-sm text-graphite/55">
                Категория не найдена
              </div>
            )}
          </div>

          <div className="border-t border-[#eaded7] p-2">
            <button
              className="flex w-full items-center gap-2 rounded-2xl px-3 py-3 text-sm font-black text-coral transition hover:bg-[#fbf8f4]"
              onClick={() => {
                setNewCategoryName(query);
                setCreateError("");
                setIsCreateOpen(true);
              }}
              type="button"
            >
              <Plus className="h-4 w-4" />
              Добавить новую категорию
            </button>
          </div>
        </div>
      ) : null}

      {isCreateOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[28px] border border-white/70 bg-white p-6 shadow-soft">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-black text-ink">
                  Новая категория
                </h3>
                <p className="mt-1 text-sm text-graphite/55">
                  Категория сразу сохранится и выберется в форме.
                </p>
              </div>
              <button
                className="admin-icon-button"
                onClick={() => setIsCreateOpen(false)}
                type="button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form className="space-y-4" onSubmit={(event) => void handleCreateCategory(event)}>
              <AdminField label="Название категории">
                <input
                  className="admin-input"
                  value={newCategoryName}
                  onChange={(event) => setNewCategoryName(event.target.value)}
                  placeholder="Например, Концерты и шоу"
                  required
                />
              </AdminField>

              {createError ? <AdminAlert tone="error">{createError}</AdminAlert> : null}

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  className="admin-secondary-button"
                  onClick={() => setIsCreateOpen(false)}
                  type="button"
                >
                  Отмена
                </button>
                <button
                  className="admin-primary-button"
                  disabled={isCreating}
                  type="submit"
                >
                  {isCreating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Создать категорию
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
