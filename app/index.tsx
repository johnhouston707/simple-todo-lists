import AsyncStorage from "@react-native-async-storage/async-storage";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  FlatList,
  Modal,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type Task = { id: string; title: string; done: boolean; reminderAt?: number; notifId?: string };
const STORAGE_KEY = "TINYTASKS_V1";

export default function HomeScreen() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [text, setText] = useState("");

  // Modal state for picking reminder time
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerDate, setPickerDate] = useState<Date>(new Date(Date.now() + 10 * 60 * 1000));
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  // Notifications
  useEffect(() => {
    (async () => {
      try {
        Notifications.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowAlert: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
          }),
        });
        const settings = await Notifications.getPermissionsAsync();
        if (settings.status !== "granted") {
          await Notifications.requestPermissionsAsync();
        }
      } catch (e) {
        console.log("Notif permission error:", e);
      }
    })();
  }, []);

  // Load / Save
  useEffect(() => {
    (async () => {
      try {
        const json = await AsyncStorage.getItem(STORAGE_KEY);
        if (json) setTasks(JSON.parse(json));
      } catch (e) {
        console.log("Load error", e);
      }
    })();
  }, []);
  useEffect(() => {
    (async () => {
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
      } catch (e) {
        console.log("Save error", e);
      }
    })();
  }, [tasks]);

  const addTask = () => {
    const t = text.trim();
    if (!t) return;
    setTasks([{ id: Date.now().toString(), title: t, done: false }, ...tasks]);
    setText("");
  };

  const toggleTask = (id: string) => {
    setTasks(tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };

  const deleteTask = async (id: string) => {
    // Cancel any scheduled notification for this task
    const task = tasks.find((t) => t.id === id);
    if (task?.notifId) {
      try {
        await Notifications.cancelScheduledNotificationAsync(task.notifId);
      } catch {}
    }
    setTasks(tasks.filter((t) => t.id !== id));
  };

  // Open picker to set or edit reminder
  const openReminderPicker = (task: Task) => {
    setActiveTaskId(task.id);
    setPickerDate(new Date(task.reminderAt ?? Date.now() + 10 * 60 * 1000));
    setPickerOpen(true);
  };

  // Save chosen date/time → schedule (or reschedule) notification
  const saveReminder = async () => {
    if (!activeTaskId) return;
    const date = pickerDate;
    if (date.getTime() <= Date.now()) {
      Alert.alert("Choose a future time", "Pick a time that’s in the future.");
      return;
    }

    const task = tasks.find((t) => t.id === activeTaskId);
    if (!task) return;

    try {
      // Cancel previous notif if exists
      if (task.notifId) {
        try {
          await Notifications.cancelScheduledNotificationAsync(task.notifId);
        } catch {}
      }
      // Schedule new one
      const newId = await Notifications.scheduleNotificationAsync({
        content: { title: "TinyTasks Reminder", body: task.title, sound: "default", },
        trigger: date,
      });

      // Save back to state
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id ? { ...t, reminderAt: date.getTime(), notifId: newId } : t
        )
      );

      setPickerOpen(false);
      setActiveTaskId(null);
      Alert.alert("Reminder set", `You’ll be notified at ${date.toLocaleString()}.`);
    } catch (e) {
      Alert.alert("Could not schedule reminder", String(e));
    }
  };

  // Date/time picker change
  const onPickerChange = (_event: DateTimePickerEvent, newDate?: Date) => {
    if (newDate) setPickerDate(newDate);
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>TinyTasks ✅</Text>

      <View style={styles.row}>
        <TextInput
          placeholderTextColor="#868686ff"
          style={styles.input}
          placeholder="Enter a task"
          value={text}
          onChangeText={setText}
          onSubmitEditing={addTask}
          returnKeyType="done"
        />
        <Button title="Add" onPress={addTask} />
      </View>

      <FlatList
        data={tasks}
        keyExtractor={(item) => item.id}
         contentContainerStyle={{ paddingHorizontal: 14 }}
        ListEmptyComponent={<Text style={styles.empty}>No tasks yet — add one above.</Text>}
        renderItem={({ item }) => (
          <View style={styles.task}>
            <Pressable onPress={() => toggleTask(item.id)} style={styles.check}>
              <Text style={[styles.checkText, item.done && styles.checked]}>
                {item.done ? "✓" : "○"}
              </Text>
            </Pressable>

            <View style={{ flex: 1 }}>
              <Text style={[styles.taskText, item.done && styles.taskTextDone]} numberOfLines={2}>
                {item.title}
              </Text>
              {item.reminderAt && (
                <Text style={styles.reminderText}>
                  🔔 {new Date(item.reminderAt).toLocaleString()}
                </Text>
              )}
            </View>

            <View style={styles.rightButtons}>
              <Button title="🔔" onPress={() => openReminderPicker(item)} />
              <Button title="X" color="red" onPress={() => deleteTask(item.id)} />
            </View>
          </View>
        )}
      />

      {/* Reminder modal */}
      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Pick reminder time</Text>
            <DateTimePicker
              value={pickerDate}
              mode="datetime"
              display="default"
              onChange={onPickerChange}
              minuteInterval={1}
            />
            <View style={styles.modalRow}>
              <Button title="Cancel" onPress={() => { setPickerOpen(false); setActiveTaskId(null); }} />
              <Button title="Save" onPress={saveReminder} />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: "#fff", paddingHorizontal: 20, },
  title: { fontSize: 28, fontWeight: "bold", marginBottom: 16, textAlign: "center", alignSelf: "center" },
  row: { flexDirection: "row", gap: 10, marginBottom: 16, alignItems: "center", paddingHorizontal: 14, },
  input: { flex: 1, borderWidth: 1, borderColor: "#ccc", padding: 10, borderRadius: 8 },
  empty: { textAlign: "center", color: "#666", marginTop: 24 },
  task: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e5e5e5",
    borderRadius: 10,
    marginBottom: 10,
  },
  check: { width: 28, alignItems: "center" },
  checkText: { fontSize: 22 },
  checked: { color: "green" },
  taskText: { fontSize: 16 },
  taskTextDone: { textDecorationLine: "line-through", color: "#888" },
  reminderText: { fontSize: 12, color: "#666", marginTop: 4 },
  rightButtons: { flexDirection: "row", gap: 8 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: { backgroundColor: "white", borderRadius: 12, padding: 16, width: "100%" },
  modalTitle: { fontSize: 18, fontWeight: "600", marginBottom: 12, textAlign: "center" },
  modalRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
});
