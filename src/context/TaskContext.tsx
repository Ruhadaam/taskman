import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { supabase, TABLES } from "../config/lib";
import { Task, RecurringTask } from "../types";
import { useAuth } from "./AuthContext";
import { Alert, Platform, UIManager, AppState } from "react-native";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface TaskContextType {
    tasks: Task[];
    recurringTasks: RecurringTask[];
    loading: boolean;
    loadTasks: () => Promise<void>;
    addTask: (task: Omit<Task, "id" | "createdAt">) => Promise<boolean>;
    addRecurringTask: (title: string, daysOfWeek?: number[]) => Promise<boolean>;
    completeRecurringTask: (taskId: string) => Promise<void>;
    uncompleteRecurringTask: (taskId: string) => Promise<void>;
    updateTaskStatus: (taskId: string, status: Task["status"]) => Promise<void>;
    updateTask: (taskId: string, updates: Partial<Task>) => Promise<boolean>;
    deleteTask: (taskId: string) => Promise<void>;
    updateRecurringTask: (taskId: string, title: string, daysOfWeek?: number[]) => Promise<boolean>;
    deleteRecurringTask: (taskId: string) => Promise<void>;
    convertTaskToRecurring: (taskId: string, title: string, daysOfWeek?: number[]) => Promise<boolean>;
    convertRecurringToTask: (taskId: string, title: string, date?: Date) => Promise<boolean>;
    getTurkeyDateKey: (date: Date) => string;
    getTurkeyDayOfWeek: (date: Date) => number;
}

const MAX_DAILY_TASKS = 10;
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DAY_NAMES_TR = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

const getNormalizedDaysOfWeek = (daysOfWeek?: (number | string)[]): number[] => {
    if (!daysOfWeek || daysOfWeek.length === 0) return ALL_DAYS;
    return daysOfWeek.map((d) => Number(d));
};

const getDateKeyDayOfWeek = (dateKey: string): number => {
    const [y, m, d] = dateKey.split("-").map(Number);
    return new Date(y, m - 1, d).getDay();
};

const formatDateKeyTR = (dateKey: string): string => {
    const [yyyy, mm, dd] = dateKey.split("-");
    return `${dd}.${mm}.${yyyy}`;
};

const TaskContext = createContext<TaskContextType | undefined>(undefined);

const toTurkeyISOString = (date: Date) => {
    return date.toISOString();
};

const getTurkeyDateKey = (date: Date) => {
    const turkeyTimeStr = date.toLocaleString("en-US", {
        timeZone: "Europe/Istanbul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    });
    // turkeyTimeStr format: "MM/DD/YYYY"
    const [mm, dd, yyyy] = turkeyTimeStr.split('/');
    return `${yyyy}-${mm}-${dd}`;
};

const getTurkeyDayOfWeek = (date: Date) => {
    // Türkiye saatine göre tarihi al (M/D/YYYY formatında)
    const turkeyDateStr = date.toLocaleString("en-US", {
        timeZone: "Europe/Istanbul",
        year: "numeric",
        month: "numeric",
        day: "numeric",
    });
    
    // M/D/YYYY parçalarına ayır
    const [m, d, y] = turkeyDateStr.split('/').map(Number);
    
    // Bu tarih bileşenleriyle yeni bir tarih oluştur (Cihazın yerel saatinden bağımsız gün değerini verir)
    const turkeyDate = new Date(y, m - 1, d);
    
    // 0: Pazar, 1: Pazartesi ... 6: Cumartesi
    return turkeyDate.getDay();
};

export const TaskProvider: React.FC<{ children: React.ReactNode }> = ({
    children,
}) => {
    const { user } = useAuth();
    const [tasks, setTasks] = useState<Task[]>([]);
    const [recurringTasks, setRecurringTasks] = useState<RecurringTask[]>([]);
    const [loading, setLoading] = useState(false);
    const flagQueueRef = useRef<Promise<void>>(Promise.resolve());

    const triggerProfileUpdateFlag = React.useCallback((): Promise<void> => {
        const userId = user?.id;
        if (!userId) return Promise.resolve();

        const runToggle = async () => {
            const MAX_ATTEMPTS = 2;
            for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
                try {
                    const { data, error: selectError } = await supabase
                        .from(TABLES.PROFILES)
                        .select("update_flag")
                        .eq("id", userId)
                        .single();

                    if (selectError) throw selectError;

                    const currentFlag = Boolean(data?.update_flag);
                    const nextFlag = !currentFlag;

                    const { data: updated, error: updateError } = await supabase
                        .from(TABLES.PROFILES)
                        .update({ update_flag: nextFlag })
                        .eq("id", userId)
                        .select("update_flag")
                        .single();

                    if (updateError) throw updateError;
                    if (updated?.update_flag !== nextFlag) {
                        throw new Error("update_flag doğrulaması başarısız");
                    }
                    return;
                } catch (error) {
                    console.error(
                        `update_flag güncellenirken hata (deneme ${attempt}/${MAX_ATTEMPTS}):`,
                        error
                    );
                    if (attempt < MAX_ATTEMPTS) {
                        await new Promise((resolve) => setTimeout(resolve, 400));
                    }
                }
            }
        };

        const nextTask = flagQueueRef.current.then(runToggle, runToggle);
        flagQueueRef.current = nextTask;
        return nextTask;
    }, [user?.id]);

    const loadTasks = React.useCallback(async () => {
        if (!user?.id) {
            console.log("⚠️ [TaskContext] loadTasks iptal edildi: user?.id bulunamadı", user);
            return;
        }
        console.log(`📡 [TaskContext] Görevler çekiliyor... (Kullanıcı ID: ${user.id})`);
        try {
            setLoading(true);
            const { data, error } = await supabase
                .from(TABLES.TASKS)
                .select("*")
                .eq("createdBy", user.id);

            if (error) throw error;

            console.log(`📥 [TaskContext] Supabase'den gelen ham normal görev sayısı: ${data?.length || 0}`);
            if (data && data.length > 0) {
                console.log("📋 [TaskContext] Gelen görevler:", JSON.stringify(data, null, 2));
            }

            const tasksList = data?.map((task) => ({
                ...task,
                status: task.status,
                createdAt: task.createdAt ? new Date(task.createdAt) : new Date(),
                createdBy: task.createdBy || "",
                isArchived: task.isArchived ?? false,
                updatedAt: task.updatedAt ? new Date(task.updatedAt) : undefined,
            })) || [];

            tasksList.sort((a, b) => {
                const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                return aTime - bTime;
            });
            console.log(`✅ [TaskContext] State'e yazılan normal görev sayısı: ${tasksList.length}`);
            setTasks(tasksList);
        } catch (error: any) {
            console.error("❌ [TaskContext] Görevler yüklenirken hata:", error?.message || error?.details || JSON.stringify(error, null, 2));
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    const loadRecurringTasks = React.useCallback(async () => {
        if (!user?.id) {
            console.log("⚠️ [TaskContext] loadRecurringTasks iptal edildi: user?.id bulunamadı");
            return;
        }
        console.log(`📡 [TaskContext] Sabit görevler çekiliyor... (Kullanıcı ID: ${user.id})`);
        try {
            const { data, error } = await supabase
                .from(TABLES.RECURRING_TASKS)
                .select("*")
                .eq("createdby", user.id);

            if (error) throw error;

            console.log(`📥 [TaskContext] Supabase'den gelen ham sabit görev sayısı: ${data?.length || 0}`);
            if (data && data.length > 0) {
                console.log("🔁 [TaskContext] Gelen sabit görevler:", JSON.stringify(data, null, 2));
            }

            const recurringList = data?.map((task) => ({
                ...task,
                lastCompletedAt: task.lastcompletedat ? new Date(task.lastcompletedat) : undefined,
                createdAt: task.createdat ? new Date(task.createdat) : undefined,
                daysOfWeek: task.daysofweek || undefined,
                createdBy: task.createdby || "",
            })) || [];
            console.log(`✅ [TaskContext] State'e yazılan sabit görev sayısı: ${recurringList.length}`);
            setRecurringTasks(recurringList);
        } catch (error: any) {
            console.error("❌ [TaskContext] Sabit görevler yüklenirken hata:", error?.message || error?.details || JSON.stringify(error, null, 2));
        }
    }, [user?.id]);

    useEffect(() => {
        if (user?.id) {
            loadTasks();
            loadRecurringTasks();
        } else {
            setTasks([]);
            setRecurringTasks([]);
        }
    }, [user?.id, loadTasks, loadRecurringTasks]);

    // Uygulama arka plandan ön plana geldiğinde görevleri yenilemek için
    useEffect(() => {
        const subscription = AppState.addEventListener("change", (nextAppState) => {
            if (nextAppState === "active" && user?.id) {
                loadTasks();
                loadRecurringTasks();
            }
        });

        return () => {
            subscription.remove();
        };
    }, [user?.id, loadTasks, loadRecurringTasks]);


    const getDayTaskCount = React.useCallback((
        date: Date,
        options?: { excludeTaskId?: string; excludeRecurringTaskId?: string }
    ) => {
        const dateKey = getTurkeyDateKey(date);
        const dayOfWeek = getTurkeyDayOfWeek(date);

        const normalCount = tasks.filter(t =>
            !t.isArchived &&
            t.id !== options?.excludeTaskId &&
            t.createdAt &&
            getTurkeyDateKey(new Date(t.createdAt)) === dateKey
        ).length;

        const recurringCount = recurringTasks.filter(rt =>
            rt.id !== options?.excludeRecurringTaskId &&
            getNormalizedDaysOfWeek(rt.daysOfWeek).includes(dayOfWeek)
        ).length;

        return normalCount + recurringCount;
    }, [tasks, recurringTasks]);

    const addTask = React.useCallback(async (newTask: Omit<Task, "id" | "createdAt">): Promise<boolean> => {
        if (!user?.id) return false;

        const dateObj = (newTask as any).createdAt || new Date();
        const selectedDate = dateObj instanceof Date ? dateObj : new Date(dateObj);

        if (getDayTaskCount(selectedDate) >= MAX_DAILY_TASKS) {
            Alert.alert("Limit Dolu", "Seçilen gün için ekranda toplam en fazla 10 görev olabilir (sabit ve normal görevler dahil).");
            return false;
        }
        const clientId = "c-" + Math.random().toString();
        const optimisticTask: Task = { ...newTask, id: clientId, clientId, createdAt: selectedDate, status: 'waiting', createdBy: user.id };
        setTasks(prev => [...prev, optimisticTask]);

        try {
            const trDateIso = toTurkeyISOString(selectedDate);
            const updateDateIso = toTurkeyISOString(new Date());
            const { data, error } = await supabase.from(TABLES.TASKS).insert([{
                title: newTask.title,
                status: "waiting",
                createdAt: trDateIso,
                createdBy: user.id,
                isArchived: false,
                updatedAt: updateDateIso,
            }]).select().single();
            if (error) throw error;
            // Keep clientId for stable React keys
            setTasks(prev => prev.map(t => t.clientId === clientId ? { ...data, createdAt: selectedDate, createdBy: data.createdBy || "" } : t));
            await triggerProfileUpdateFlag();
            return true;
        } catch (error: any) {
            console.error("Görev ekleme hatası:", error);
            Alert.alert("Supabase Hatası", error?.message || JSON.stringify(error));
            setTasks(prev => prev.filter(t => t.clientId !== clientId));
            return false;
        }
    }, [user?.id, getDayTaskCount, triggerProfileUpdateFlag]);

    const updateTaskStatus = React.useCallback(async (taskId: string, status: Task["status"]) => {
        const updateDate = toTurkeyISOString(new Date());
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status, updatedAt: updateDate } : t));
        try {
            const { error } = await supabase.from(TABLES.TASKS).update({ status, updatedAt: updateDate }).eq("id", taskId);
            if (error) throw error;
            await triggerProfileUpdateFlag();
        } catch (error) {
            console.error("Status update error", error);
            loadTasks();
        }
    }, [loadTasks, triggerProfileUpdateFlag]);

    const updateTask = React.useCallback(async (taskId: string, updates: Partial<Task>): Promise<boolean> => {
        const existingTask = tasks.find(t => t.id === taskId);
        const newCreatedAt = updates.createdAt
            ? (updates.createdAt instanceof Date ? updates.createdAt : new Date(updates.createdAt))
            : undefined;
        const targetDate = newCreatedAt ?? (existingTask?.createdAt ? new Date(existingTask.createdAt) : undefined);
        const targetArchived = updates.isArchived !== undefined ? updates.isArchived : (existingTask?.isArchived ?? false);

        const isMovingToDifferentDate =
            !!newCreatedAt &&
            (!existingTask?.createdAt || getTurkeyDateKey(new Date(existingTask.createdAt)) !== getTurkeyDateKey(newCreatedAt));
        const isUnarchiving = existingTask?.isArchived === true && targetArchived === false;

        if (!targetArchived && targetDate && (isMovingToDifferentDate || isUnarchiving)) {
            if (getDayTaskCount(targetDate, { excludeTaskId: taskId }) >= MAX_DAILY_TASKS) {
                Alert.alert("Limit Dolu", "Seçilen gün için ekranda toplam en fazla 10 görev olabilir (sabit ve normal görevler dahil).");
                return false;
            }
        }

        const updateDate = toTurkeyISOString(new Date());
        const dbUpdates: any = { updatedAt: updateDate };
        if (updates.title !== undefined) dbUpdates.title = updates.title;
        if (updates.status !== undefined) dbUpdates.status = updates.status;
        if (updates.isArchived !== undefined) dbUpdates.isArchived = updates.isArchived;
        if (newCreatedAt !== undefined) {
            dbUpdates.createdAt = toTurkeyISOString(newCreatedAt);
        }

        setTasks(prev => prev.map(t => t.id === taskId ? {
            ...t,
            ...updates,
            ...(newCreatedAt ? { createdAt: newCreatedAt } : {}),
            updatedAt: updateDate
        } : t));

        try {
            const { error } = await supabase.from(TABLES.TASKS).update(dbUpdates).eq("id", taskId);
            if (error) {
                console.error("Supabase update error:", error);
                throw error;
            }
            await triggerProfileUpdateFlag();
            return true;
        } catch (error) {
            console.error("Update error", error);
            loadTasks();
            return false;
        }
    }, [tasks, getDayTaskCount, loadTasks, triggerProfileUpdateFlag]);

    const deleteTask = React.useCallback(async (taskId: string) => {
        setTasks(prev => prev.filter(t => t.id !== taskId));
        try {
            const { error } = await supabase.from(TABLES.TASKS).delete().eq("id", taskId);
            if (error) throw error;
            await triggerProfileUpdateFlag();
        } catch (error) {
            console.error("Delete error", error);
            loadTasks();
        }
    }, [loadTasks, triggerProfileUpdateFlag]);

    const checkRecurringTaskLimits = React.useCallback((
        daysOfWeek?: number[],
        options?: { excludeRecurringTaskId?: string; excludeTaskId?: string }
    ): string | null => {
        const targetDays = getNormalizedDaysOfWeek(daysOfWeek);
        const todayKey = getTurkeyDateKey(new Date());

        const normalCountsByDate = new Map<string, number>();
        for (const t of tasks) {
            if (t.isArchived || t.id === options?.excludeTaskId || !t.createdAt) continue;
            const dateKey = getTurkeyDateKey(new Date(t.createdAt));
            if (dateKey < todayKey) continue;
            normalCountsByDate.set(dateKey, (normalCountsByDate.get(dateKey) || 0) + 1);
        }

        for (const day of targetDays) {
            let recurringCount = 0;
            for (const rt of recurringTasks) {
                if (options?.excludeRecurringTaskId && rt.id === options.excludeRecurringTaskId) continue;
                if (getNormalizedDaysOfWeek(rt.daysOfWeek).includes(day)) {
                    recurringCount++;
                }
            }

            if (recurringCount >= MAX_DAILY_TASKS) {
                return `${DAY_NAMES_TR[day]} günü için ekranda toplam en fazla ${MAX_DAILY_TASKS} görev olabilir (sabit ve normal görevler dahil).`;
            }

            for (const [dateKey, normalCount] of normalCountsByDate) {
                if (getDateKeyDayOfWeek(dateKey) === day && recurringCount + normalCount >= MAX_DAILY_TASKS) {
                    if (dateKey === todayKey) {
                        return `Bugün (${DAY_NAMES_TR[day]}) için ekranda toplam en fazla ${MAX_DAILY_TASKS} görev olabilir (sabit ve normal görevler dahil).`;
                    }
                    return `${formatDateKeyTR(dateKey)} (${DAY_NAMES_TR[day]}) için ekranda toplam en fazla ${MAX_DAILY_TASKS} görev olabilir (sabit ve normal görevler dahil).`;
                }
            }
        }
        return null;
    }, [tasks, recurringTasks]);

    const addRecurringTask = React.useCallback(async (title: string, daysOfWeek?: number[]): Promise<boolean> => {
        if (!user?.id) return false;
        const limitError = checkRecurringTaskLimits(daysOfWeek);
        if (limitError) {
            Alert.alert("Limit Dolu", limitError);
            return false;
        }
        try {
            const clientId = "rc-" + Math.random().toString();
            const trNow = new Date();
            const finalDays = getNormalizedDaysOfWeek(daysOfWeek);
            const { data, error } = await supabase.from(TABLES.RECURRING_TASKS).insert([{
                title,
                createdby: user.id,
                createdat: toTurkeyISOString(trNow),
                daysofweek: finalDays
            }]).select().single();
            if (error) throw error;
            setRecurringTasks(prev => [...prev, {
                ...data,
                clientId,
                lastCompletedAt: undefined,
                createdAt: data.createdat ? new Date(data.createdat) : new Date(),
                daysOfWeek: finalDays
            }]);
            await triggerProfileUpdateFlag();
            return true;
        } catch (error) {
            console.error("Sabit görev ekleme hatası:", error);
            return false;
        }
    }, [user?.id, checkRecurringTaskLimits, triggerProfileUpdateFlag]);

    const completeRecurringTask = React.useCallback(async (taskId: string) => {
        const now = new Date();
        setRecurringTasks(prev => prev.map(t => t.id === taskId ? { ...t, lastCompletedAt: now } : t));
        try {
            const { error } = await supabase.from(TABLES.RECURRING_TASKS).update({ lastcompletedat: toTurkeyISOString(now) }).eq("id", taskId);
            if (error) throw error;
            await triggerProfileUpdateFlag();
        } catch (error) {
            console.error("Sabit görev tamamlama hatası:", error);
            loadRecurringTasks();
        }
    }, [loadRecurringTasks, triggerProfileUpdateFlag]);

    const uncompleteRecurringTask = React.useCallback(async (taskId: string) => {
        setRecurringTasks(prev => prev.map(t => t.id === taskId ? { ...t, lastCompletedAt: undefined } : t));
        try {
            const { error } = await supabase.from(TABLES.RECURRING_TASKS).update({ lastcompletedat: null }).eq("id", taskId);
            if (error) throw error;
            await triggerProfileUpdateFlag();
        } catch (error) {
            console.error("Sabit görev geri alma hatası:", error);
            loadRecurringTasks();
        }
    }, [loadRecurringTasks, triggerProfileUpdateFlag]);

    const updateRecurringTask = React.useCallback(async (taskId: string, title: string, daysOfWeek?: number[]): Promise<boolean> => {
        const finalDays = getNormalizedDaysOfWeek(daysOfWeek);
        const existingTask = recurringTasks.find(t => t.id === taskId);

        let limitError: string | null = null;
        if (existingTask) {
            const existingDays = getNormalizedDaysOfWeek(existingTask.daysOfWeek);
            const addedDays = finalDays.filter(d => !existingDays.includes(d));
            if (addedDays.length > 0) {
                limitError = checkRecurringTaskLimits(addedDays, { excludeRecurringTaskId: taskId });
            }
        } else {
            limitError = checkRecurringTaskLimits(finalDays, { excludeRecurringTaskId: taskId });
        }

        if (limitError) {
            Alert.alert("Limit Dolu", limitError);
            return false;
        }
        setRecurringTasks(prev => prev.map(t => t.id === taskId ? { ...t, title, daysOfWeek: finalDays } : t));
        try {
            const { error } = await supabase.from(TABLES.RECURRING_TASKS).update({
                title,
                daysofweek: finalDays
            }).eq("id", taskId);
            if (error) throw error;
            await triggerProfileUpdateFlag();
            return true;
        } catch (error) {
            console.error("Sabit görev güncelleme hatası:", error);
            loadRecurringTasks();
            return false;
        }
    }, [recurringTasks, checkRecurringTaskLimits, loadRecurringTasks, triggerProfileUpdateFlag]);

    const deleteRecurringTask = React.useCallback(async (taskId: string) => {
        setRecurringTasks(prev => prev.filter(t => t.id !== taskId));
        try {
            const { error } = await supabase.from(TABLES.RECURRING_TASKS).delete().eq("id", taskId);
            if (error) throw error;
            await triggerProfileUpdateFlag();
        } catch (error) {
            console.error("Sabit görev silme hatası:", error);
            loadRecurringTasks();
        }
    }, [loadRecurringTasks, triggerProfileUpdateFlag]);

    const convertTaskToRecurring = React.useCallback(async (taskId: string, title: string, daysOfWeek?: number[]): Promise<boolean> => {
        const limitError = checkRecurringTaskLimits(daysOfWeek, { excludeTaskId: taskId });
        if (limitError) {
            Alert.alert("Limit Dolu", limitError);
            return false;
        }
        try {
            const trNow = new Date();
            const finalDays = getNormalizedDaysOfWeek(daysOfWeek);
            const { error: insertError } = await supabase.from(TABLES.RECURRING_TASKS).insert([{
                title,
                createdby: user?.id,
                createdat: toTurkeyISOString(trNow),
                daysofweek: finalDays
            }]);
            if (insertError) throw insertError;
            const { error: deleteError } = await supabase.from(TABLES.TASKS).delete().eq("id", taskId);
            if (deleteError) throw deleteError;
            await triggerProfileUpdateFlag();
            loadTasks();
            loadRecurringTasks();
            return true;
        } catch (error) {
            console.error("Dönüştürme hatası:", error);
            return false;
        }
    }, [user?.id, checkRecurringTaskLimits, loadTasks, loadRecurringTasks, triggerProfileUpdateFlag]);

    const convertRecurringToTask = React.useCallback(async (taskId: string, title: string, date?: Date): Promise<boolean> => {
        const selectedDate = date || new Date();
        if (getDayTaskCount(selectedDate, { excludeRecurringTaskId: taskId }) >= MAX_DAILY_TASKS) {
            Alert.alert("Limit Dolu", "Seçilen gün için ekranda toplam en fazla 10 görev olabilir (sabit ve normal görevler dahil).");
            return false;
        }
        setRecurringTasks(prev => prev.filter(t => t.id !== taskId));
        const tempId = "temp-task-" + Math.random().toString();
        setTasks(prev => [...prev, { id: tempId, title, status: "waiting", createdAt: selectedDate, createdBy: user?.id || "" }]);
        try {
            const { error: deleteError } = await supabase.from(TABLES.RECURRING_TASKS).delete().eq("id", taskId);
            if (deleteError) throw deleteError;
            const trDateIso = toTurkeyISOString(selectedDate);
            const updateDateIso = toTurkeyISOString(new Date());
            const { data, error } = await supabase.from(TABLES.TASKS).insert([{
                title,
                status: "waiting",
                createdAt: trDateIso,
                createdBy: user?.id,
                isArchived: false,
                updatedAt: updateDateIso,
            }]).select().single();
            if (error) throw error;
            setTasks(prev => prev.map(t => t.id === tempId ? { ...data, createdAt: selectedDate, createdBy: data.createdBy || "" } : t));
            await triggerProfileUpdateFlag();
            return true;
        } catch (error) {
            console.error("Sabit görev normal göreve dönüştürme hatası:", error);
            loadTasks();
            loadRecurringTasks();
            return false;
        }
    }, [user?.id, getDayTaskCount, loadTasks, loadRecurringTasks, triggerProfileUpdateFlag]);

    const value = React.useMemo(() => ({
        tasks, recurringTasks, loading, loadTasks, addTask, addRecurringTask, completeRecurringTask, uncompleteRecurringTask, updateTaskStatus, updateTask, deleteTask, updateRecurringTask, deleteRecurringTask, convertTaskToRecurring, convertRecurringToTask, getTurkeyDateKey, getTurkeyDayOfWeek
    }), [tasks, recurringTasks, loading, loadTasks, addTask, addRecurringTask, completeRecurringTask, uncompleteRecurringTask, updateTaskStatus, updateTask, deleteTask, updateRecurringTask, deleteRecurringTask, convertTaskToRecurring, convertRecurringToTask]);

    return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>;
};

export const useTasks = () => {
    const context = useContext(TaskContext);
    if (context === undefined) throw new Error("useTasks must be used within a TaskProvider");
    return context;
};
