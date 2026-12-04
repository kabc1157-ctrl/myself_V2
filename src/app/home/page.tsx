import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/core/supabase/server";
import { AppShell } from "@/shared/components/app-shell";
import { listCalendarEventsRange } from "@/core/integrations/google-calendar/repository";
import { calculatePay, workedMinutes } from "@/core/payroll";
import { HomeClient } from "./home-client";
import { Suspense } from "react";
import { getLifeBalancePeriod } from "@/core/life-balance-actions";

function HomeSkeleton() {
  return <div aria-label="홈 화면을 불러오는 중" aria-live="polite" className="home-fast-shell">
    <section className="home-fast-greeting"><span/><strong/><p/></section>
    <section className="home-fast-summary"><strong/><button aria-hidden="true" tabIndex={-1}/></section>
    <section className="home-fast-card"><strong/><div/><div/></section>
    <section className="home-fast-card home-fast-card-large"><strong/><div/><div/></section>
  </div>;
}

async function HomeContent() {
  const supabase = await createSupabaseServerClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/auth/login");
  const lifeBalancePromise = getLifeBalancePeriod("7d");
  const { data: profile } = await supabase.from("profiles").select("nickname,timezone").eq("user_id", user.id).maybeSingle(); const timeZone = profile?.timezone || "Asia/Seoul"; const now = new Date(); const date = new Intl.DateTimeFormat("en-CA", { timeZone }).format(now); const month = date.slice(0, 7); const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", hour12: false }).format(now)); const greeting = hour < 6 ? "좋은 새벽이에요." : hour < 12 ? "좋은 아침이에요." : hour < 18 ? "좋은 오후예요." : "좋은 저녁이에요."; const dayOfWeek = new Date(date + "T00:00:00Z").getUTCDay();
  const [{ data: prefs }, { data: priorities }, { data: todos }, { data: routines }, { data: occurrences }, { data: checklists }, { data: memos }, { data: projects }, { data: projectTodos }, { data: diary }, { data: plans }, { data: homeOrder }, { data: monthlyDiary }, { data: exerciseRecords }, { data: readingBooks }, { data: readingLogs }, { data: workShifts }, { data: investmentTrades }] = await Promise.all([
    supabase.from("module_preferences").select("module_key,enabled").eq("user_id", user.id),
    supabase.from("priority_slots").select("rank,todos(id,title,is_completed)").eq("user_id", user.id).eq("priority_date", date).order("rank"),
    supabase.from("todos").select("id,title,is_completed,projects(id,title)").eq("user_id", user.id).eq("planned_date", date).order("is_completed").order("created_at", { ascending: false }),
    supabase.from("routine_definitions").select("id,title,period,weekdays").eq("user_id", user.id).eq("is_active", true).is("archived_at", null).is("deleted_at", null),
    supabase.from("routine_occurrences").select("routine_id,status").eq("user_id", user.id).eq("occurrence_date", date),
    supabase.from("checklists").select("id,title,is_pinned,checklist_items(id,content,is_completed,order_index)").eq("user_id", user.id).eq("is_pinned", true).is("deleted_at", null).order("updated_at", { ascending: false }).limit(2),
    supabase.from("memos").select("id,title,content,is_pinned").eq("user_id", user.id).eq("is_pinned", true).is("deleted_at", null).order("updated_at", { ascending: false }).limit(3),
    supabase.from("projects").select("id,title,start_date,target_date,status,created_at").eq("user_id", user.id).in("status", ["in_progress", "completed"]).order("updated_at", { ascending: false }),
    supabase.from("todos").select("project_id,is_completed").eq("user_id", user.id).not("project_id", "is", null),
    supabase.from("diary_entries").select("id,title,content,emotion_emoji,emotion_score").eq("user_id", user.id).eq("entry_date", date).is("deleted_at", null).order("created_at", { ascending: false }).limit(3),
    supabase.from("planned_schedule_entries").select("id,todo_id,starts_at,ends_at,todos(id,title)").eq("user_id", user.id).eq("plan_date", date).order("starts_at"),
    supabase.from("home_summary_preferences").select("summary_order").eq("user_id", user.id).maybeSingle(),
    supabase.from("diary_entries").select("entry_date").eq("user_id", user.id).is("deleted_at", null).gte("entry_date", `${month}-01`).lte("entry_date", `${month}-31`),
    supabase.from("exercise_records").select("exercise_date,exercise_type").eq("user_id", user.id).is("deleted_at", null).gte("exercise_date", `${month}-01`).lte("exercise_date", `${month}-31`),
    supabase.from("reading_books").select("id,total_pages").eq("user_id", user.id).is("deleted_at", null),
    supabase.from("reading_logs").select("book_id,reading_date,pages_read").eq("user_id", user.id).is("deleted_at", null),
    supabase.from("work_shifts").select("work_date,start_time,end_time,break_minutes,pay_type,pay_rate,quantity,additional_pay").eq("user_id", user.id).is("deleted_at", null).gte("work_date", `${month}-01`).lte("work_date", `${month}-31`),
    supabase.from("investment_trades").select("trade_date,total_amount").eq("user_id", user.id).gte("trade_date", `${month}-01`).lte("trade_date", `${month}-31`)
  ]);
  const enabled = Object.fromEntries((prefs ?? []).map((item) => [item.module_key, item.enabled])) as Record<string, boolean>; const show = (key: string, required = false) => required || enabled[key] === true;
  let calendar: Awaited<ReturnType<typeof listCalendarEventsRange>> = { connected: false, events: [] }; if (show("schedule")) { try { const nextDate = new Date(`${date}T00:00:00Z`); nextDate.setUTCDate(nextDate.getUTCDate() + 1); calendar = await listCalendarEventsRange(user.id, date, nextDate.toISOString().slice(0, 10), timeZone); } catch (error) { console.error("[home google calendar] 조회 실패", error instanceof Error ? error.message : "unknown_error"); calendar = { connected: true, unavailable: true, errorCode: "server_error", events: [] }; } }
  const targetRoutines = (routines ?? []).filter((routine) => routine.weekdays.includes(dayOfWeek)); const doneIds = new Set((occurrences ?? []).filter((item) => item.status === "completed").map((item) => item.routine_id)); const projectCount = new Map<string, { completed: number; total: number }>(); for (const todo of projectTodos ?? []) { if (!todo.project_id) continue; const item = projectCount.get(todo.project_id) ?? { completed: 0, total: 0 }; item.total += 1; if (todo.is_completed) item.completed += 1; projectCount.set(todo.project_id, item); }
  const routine = { completed: targetRoutines.filter((item) => doneIds.has(item.id)).length, total: targetRoutines.length, incomplete: targetRoutines.filter((item) => !doneIds.has(item.id)).slice(0, 4).map((item) => ({ id: item.id, title: item.title, period: item.period })) };
  const checklistData = (checklists ?? []).map((item) => ({ id: item.id, title: item.title, completedCount: item.checklist_items?.filter((child: { is_completed: boolean }) => child.is_completed).length ?? 0, totalCount: item.checklist_items?.length ?? 0, items: (item.checklist_items ?? []).map((child: { id:string; content:string; is_completed:boolean; order_index:number }) => ({ id: child.id, content: child.content, is_completed: child.is_completed, order_index: child.order_index })) }));
  const monthEnd = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10); const projectData = (projects ?? []).filter((item) => { const start = item.start_date ?? item.created_at.slice(0, 10); const end = item.target_date ?? "9999-12-31"; return start <= monthEnd && end >= `${month}-01`; }).map((item) => ({ ...item, completed: projectCount.get(item.id)?.completed ?? 0, total: projectCount.get(item.id)?.total ?? 0 })); const priorityData = (priorities ?? []).map((item) => { const linkedTodo = Array.isArray(item.todos) ? item.todos[0] : item.todos; return { rank: item.rank, todoId: linkedTodo?.id ?? "", title: linkedTodo?.title ?? "", is_completed: linkedTodo?.is_completed ?? false }; }); const todoData = (todos ?? []).map((item) => { const linkedProject = Array.isArray(item.projects) ? item.projects[0] : item.projects; return { id: item.id, title: item.title, is_completed: item.is_completed, projectTitle: linkedProject?.title ?? null }; });
  const exerciseDays = new Set((exerciseRecords ?? []).map((item) => item.exercise_date)).size;
  const exerciseByType = (type: string) => new Set((exerciseRecords ?? []).filter((item) => item.exercise_type === type).map((item) => item.exercise_date)).size;
  const pagesByBook = new Map<string, number>(); for (const log of readingLogs ?? []) pagesByBook.set(log.book_id, (pagesByBook.get(log.book_id) ?? 0) + Number(log.pages_read));
  const completedBooks = (readingBooks ?? []).filter((book) => (pagesByBook.get(book.id) ?? 0) >= Number(book.total_pages)).length;
  const currentBooks = (readingBooks ?? []).length - completedBooks;
  const monthReadingLogs = (readingLogs ?? []).filter((log) => log.reading_date.startsWith(month)).length;
  const payrollRows = (workShifts ?? []).map((shift) => ({ ...shift, calculatedPay: calculatePay(shift), workedMinutes: workedMinutes(shift) }));
  const payrollMinutes = payrollRows.reduce((sum, shift) => sum + (shift.workedMinutes ?? 0), 0);
  const summaryStats = { diaryDays: new Set((monthlyDiary ?? []).map((item) => item.entry_date)).size, exerciseDays, stretchDays: exerciseByType("stretching"), cardioDays: exerciseByType("cardio"), strengthDays: exerciseByType("strength"), completedBooks, currentBooks, monthReadingLogs, payrollAmount: payrollRows.reduce((sum, shift) => sum + shift.calculatedPay, 0), payrollCount: payrollRows.length, payrollMinutes, investmentCount: (investmentTrades ?? []).length, investmentAmount: (investmentTrades ?? []).reduce((sum, trade) => sum + Number(trade.total_amount), 0) };
  const lifeBalance = await lifeBalancePromise;
  return <HomeClient data={{ lifeBalance, date, timeZone, currentHour: Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now)) + Number(new Intl.DateTimeFormat("en-US", { timeZone, minute: "2-digit" }).format(now)) / 60, nickname: profile?.nickname ?? "", greeting, priorities: priorityData, routine, events: calendar.events, calendar, todos: todoData, plans: (plans ?? []).map((item) => ({ ...item, todos: Array.isArray(item.todos) ? item.todos[0] ?? null : item.todos })), checklists: show("memo") ? checklistData : [], memos: show("memo") ? memos ?? [] : [], projects: show("schedule") ? projectData : [], diary: diary ?? [], summaryStats, summaryOrder: Array.isArray(homeOrder?.summary_order) ? homeOrder.summary_order.filter((key): key is string => typeof key === "string") : [], modules: { schedule: show("schedule"), memo: show("memo"), project: show("schedule"), exercise: show("exercise"), reading: show("reading"), payroll: show("payroll"), investment: show("investment") } }} />;
}

export default function Home() {
  return <AppShell><Suspense fallback={<HomeSkeleton/>}><HomeContent/></Suspense></AppShell>;
}
