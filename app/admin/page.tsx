"use client";

import {
  CalendarDays,
  CheckCircle2,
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
  event_date: string | null;
  start_time: string | null;
  price: string | null;
  ticket_url: string | null;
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
  address: string | null;
};

type EventsApiResponse = {
  data?: AdminEventRow[];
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
  occurrences: EventOccurrence[];
  price: string;
  ticket_url: string;
  image_url: string;
};

type ScreenMode = "list" | "create" | "edit";

const emptyForm: EventFormState = {
  title: "",
  description: "",
  category: "",
  place_id: "",
  occurrences: [{ event_date: "", start_time: "" }],
  price: "",
  ticket_url: "",
  image_url: ""
};

function eventToForm(event: AdminEventRow): EventFormState {
  return {
    title: event.title ?? "",
    description: event.description ?? "",
    category: event.category ?? "",
    place_id: event.place_id ?? "",
    occurrences: [
      {
        event_date: normalizeDateInput(event.event_date),
        start_time: normalizeTimeInput(event.start_time)
      }
    ],
    price: event.price ?? "",
    ticket_url: event.ticket_url ?? "",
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

  if (!event.start_time) {
    return date;
  }

  return `${date}, ${event.start_time.slice(0, 5)}`;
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
    return categories
      .filter((category) => category.is_active !== false)
      .filter((category) => !category.type || category.type === "event")
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((category) => category.name)
      .filter((name): name is string => Boolean(name));
  }, [categories]);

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
      supabase.from("categories").select("*").order("sort_order", { ascending: true }),
      supabase.from("places").select("id, title, address").order("title", { ascending: true })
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

    if (!categoriesResponse.error) {
      setCategories((categoriesResponse.data ?? []) as CategoryRow[]);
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
      price: form.price.trim() || null,
      ticket_url: form.ticket_url.trim() || null,
      image_url: form.image_url.trim() || null
    };

    const occurrences = (form.occurrences.length
      ? form.occurrences
      : emptyForm.occurrences
    ).map((occurrence) => ({
      event_date: occurrence.event_date || null,
      start_time: occurrence.start_time || null
    }));

    if (mode === "edit" && editingEvent) {
      const [firstOccurrence, ...extraOccurrences] = occurrences;
      const updateResponse = await supabase
        .from("events")
        .update({
          ...basePayload,
          event_date: firstOccurrence?.event_date ?? null,
          start_time: firstOccurrence?.start_time ?? null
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
              event_date: occurrence.event_date,
              start_time: occurrence.start_time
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
            event_date: occurrence.event_date,
            start_time: occurrence.start_time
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
            places={places}
            isSaving={isSaving}
            onCancel={closeForm}
            onSubmit={(event) => void handleSave(event)}
            onChange={updateForm}
            onOccurrenceChange={updateOccurrence}
            onOccurrenceAdd={addOccurrence}
            onOccurrenceRemove={removeOccurrence}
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
  onOccurrenceRemove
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
            <select
              className="admin-input"
              value={form.category}
              onChange={(event) => onChange("category", event.target.value)}
            >
              <option value="">Выберите категорию</option>
              {visibleCategories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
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
            <select
              className="admin-input"
              value={form.place_id}
              onChange={(event) => onChange("place_id", event.target.value)}
            >
              <option value="">Без привязки к локации</option>
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.title ?? "Без названия"}
                  {place.address ? `, ${place.address}` : ""}
                </option>
              ))}
            </select>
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
              value={form.ticket_url}
              onChange={(event) => onChange("ticket_url", event.target.value)}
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
