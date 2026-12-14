import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
} from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getFunctions, connectFunctionsEmulator } from "firebase/functions";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from "firebase/app-check";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

if (!firebaseConfig.apiKey) {
  throw new Error("Firebase config no definida. Revisar variables de entorno.");
}

// Evita doble inicialización
const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];

const auth = getAuth(app);
const db = getFirestore(app);
const functions = getFunctions(app);

type AppCheckGlobal = typeof globalThis & { __sportexaAppCheck?: AppCheck };

const initializeConfiguredAppCheck = (): AppCheck | null => {
  const runtimeMode = process.env.NEXT_PUBLIC_IUX11_C4R_RUNTIME_MODE?.trim().toUpperCase() || "DISABLED";
  const appCheckMode = process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_MODE?.trim().toUpperCase() || "";
  if (runtimeMode !== "PREPRODUCTION") {
    if (["MONITOR_PREPROD", "ENFORCE_PREPROD"].includes(appCheckMode)) {
      throw new Error("App Check de preproducción requiere el descriptor PREPRODUCTION.");
    }
    return null;
  }
  const expectedProjectId = process.env.NEXT_PUBLIC_IUX11_C4R_PREPRODUCTION_PROJECT_ID?.trim();
  const productionProjectId = process.env.NEXT_PUBLIC_IUX11_C4R_PRODUCTION_PROJECT_ID?.trim();
  if (!productionProjectId || expectedProjectId === productionProjectId || firebaseConfig.projectId === productionProjectId) {
    throw new Error("El proyecto de producción no puede usar el bootstrap de preproducción.");
  }
  if (!expectedProjectId || firebaseConfig.projectId !== expectedProjectId) {
    throw new Error("El proyecto Firebase no coincide con la preproducción autorizada.");
  }
  if (!["MONITOR_PREPROD", "ENFORCE_PREPROD"].includes(appCheckMode)) {
    throw new Error("App Check no está configurado para preproducción.");
  }
  const siteKey = process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY?.trim();
  if (!siteKey) throw new Error("Falta la clave pública de App Check para preproducción.");
  if (typeof window === "undefined") return null;
  const shared = globalThis as AppCheckGlobal;
  if (!shared.__sportexaAppCheck) {
    shared.__sportexaAppCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  }
  return shared.__sportexaAppCheck;
};

const appCheck = initializeConfiguredAppCheck();

const useEmulator = process.env.NEXT_PUBLIC_USE_EMULATOR === "true";
const emulatorHost = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST?.trim() || "localhost";
const emulatorPort = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 65535 ? parsed : fallback;
};
const authEmulatorPort = emulatorPort(process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_PORT, 9099);
const firestoreEmulatorPort = emulatorPort(process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_PORT, 8080);
const functionsEmulatorPort = emulatorPort(process.env.NEXT_PUBLIC_FUNCTIONS_EMULATOR_PORT, 5001);

if (useEmulator && typeof window !== "undefined") {
  console.log("🔥 Conectando a emuladores...");

  connectAuthEmulator(auth, `http://${emulatorHost}:${authEmulatorPort}`);
  connectFirestoreEmulator(db, emulatorHost, firestoreEmulatorPort);
  connectFunctionsEmulator(functions, emulatorHost, functionsEmulatorPort);
}

//console.log("USE_EMULATOR =", process.env.NEXT_PUBLIC_USE_EMULATOR);
//console.log("PROJECT_ID =", process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);


export { app, appCheck, auth, db, functions };
