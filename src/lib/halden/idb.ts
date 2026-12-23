const DB_NAME = "halden";
const DB_VERSION = 1;

let opening: Promise<IDBDatabase> | null = null;

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export function resetDbForTests(): void {
  opening = null;
}

export function openDb(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("kv")) database.createObjectStore("kv");
      if (!database.objectStoreNames.contains("media")) database.createObjectStore("media");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error ?? new Error("IndexedDB open failed"));
    };
  });
  return opening;
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  const database = await openDb();
  const tx = database.transaction("kv", "readonly");
  const value = await requestToPromise<T | undefined>(tx.objectStore("kv").get(key));
  await transactionDone(tx);
  return value;
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  const database = await openDb();
  const tx = database.transaction("kv", "readwrite");
  tx.objectStore("kv").put(value, key);
  await transactionDone(tx);
}

export async function kvDelete(key: string): Promise<void> {
  const database = await openDb();
  const tx = database.transaction("kv", "readwrite");
  tx.objectStore("kv").delete(key);
  await transactionDone(tx);
}

export async function mediaSet(key: string, value: unknown): Promise<void> {
  const database = await openDb();
  const tx = database.transaction("media", "readwrite");
  tx.objectStore("media").put(value, key);
  await transactionDone(tx);
}

export async function mediaGet<T>(key: string): Promise<T | undefined> {
  const database = await openDb();
  const tx = database.transaction("media", "readonly");
  const value = await requestToPromise<T | undefined>(tx.objectStore("media").get(key));
  await transactionDone(tx);
  return value;
}

export async function mediaDelete(key: string): Promise<void> {
  const database = await openDb();
  const tx = database.transaction("media", "readwrite");
  tx.objectStore("media").delete(key);
  await transactionDone(tx);
}

export async function clearVaultRows(): Promise<void> {
  const database = await openDb();
  const tx = database.transaction(["kv", "media"], "readwrite");
  tx.objectStore("kv").delete("vault");
  tx.objectStore("media").clear();
  await transactionDone(tx);
}
