import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc, deleteDoc } from 'firebase/firestore';
import { getStorage, ref, uploadString, getBytes, deleteObject } from 'firebase/storage';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyDUjPhtxKQAFm80zQ6y1foD4PcjEHesQss",
  authDomain: "study-vault-c2f53.firebaseapp.com",
  projectId: "study-vault-c2f53",
  storageBucket: "study-vault-c2f53.firebasestorage.app",
  messagingSenderId: "444024104736",
  appId: "1:444024104736:web:b5074548862312376f5945"
};

console.log("=========================================");
console.log("STUDYVAULT FIREBASE LIVE CONNECTIVITY TEST");
console.log("=========================================");
console.log(`Testing Project: ${firebaseConfig.projectId}`);
console.log(`Storage Bucket: ${firebaseConfig.storageBucket}`);

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);
const auth = getAuth(app);

async function testAll() {
  console.log("\n[1/3] Testing Cloud Firestore Database Connection...");
  try {
    const testDocRef = doc(db, 'system_diagnostics', 'connectivity_probe');
    const testPayload = {
      status: 'online',
      testedAt: new Date().toISOString(),
      client: 'StudyVault Diagnostics Probe'
    };
    
    console.log(" -> Attempting to write test probe to Firestore ('system_diagnostics/connectivity_probe')...");
    await setDoc(testDocRef, testPayload);
    console.log(" ✔ WRITE SUCCESS: Successfully wrote to Firestore!");

    console.log(" -> Attempting to read test probe back from Firestore...");
    const snap = await getDoc(testDocRef);
    if (snap.exists()) {
      console.log(" ✔ READ SUCCESS: Retrieved data:", JSON.stringify(snap.data()));
    } else {
      console.log(" ✖ READ WARNING: Document did not exist after write.");
    }

    console.log(" -> Cleaning up test probe from Firestore...");
    await deleteDoc(testDocRef);
    console.log(" ✔ DELETE SUCCESS: Successfully cleaned up probe!");
    console.log(" ---> FIRESTORE DATABASE IS FULLY OPERATIONAL AND WORKING! <---");
  } catch (err) {
    console.error(" ✖ FIRESTORE ERROR:", err.code || err.message);
    if (err.message && err.message.includes("NOT_FOUND")) {
      console.log("  >>> DIAGNOSIS: Cloud Firestore database has not been created yet in Firebase Console!");
      console.log("  >>> ACTION: Go to Firebase Console -> Build -> Firestore Database -> Click 'Create database'.");
    } else if (err.code === 'permission-denied') {
      console.log("  >>> DIAGNOSIS: Firestore security rules are blocking writes (rules set to false or locked).");
      console.log("  >>> ACTION: Go to Firebase Console -> Firestore Database -> Rules tab -> allow read, write: if true; (or authenticated).");
    }
  }

  console.log("\n[2/3] Testing Firebase Cloud Storage (PDF/File Bucket)...");
  try {
    const testStorageRef = ref(storage, 'system_diagnostics/probe.txt');
    console.log(" -> Attempting to upload test text file to Storage...");
    await uploadString(testStorageRef, "StudyVault Cloud Storage Probe OK");
    console.log(" ✔ UPLOAD SUCCESS: Uploaded file to Cloud Storage!");

    console.log(" -> Attempting to read test file from Storage...");
    const bytes = await getBytes(testStorageRef);
    const text = new TextDecoder().decode(bytes);
    console.log(" ✔ DOWNLOAD SUCCESS: Read file contents:", text);

    console.log(" -> Cleaning up test file from Storage...");
    await deleteObject(testStorageRef);
    console.log(" ✔ STORAGE DELETE SUCCESS: Cleaned up test probe!");
    console.log(" ---> FIREBASE STORAGE IS FULLY OPERATIONAL AND WORKING! <---");
  } catch (err) {
    console.error(" ✖ STORAGE ERROR:", err.code || err.message);
    if (err.code === 'storage/bucket-not-found') {
      console.log("  >>> DIAGNOSIS: Storage Bucket has not been enabled yet in Firebase Console!");
      console.log("  >>> ACTION: Go to Firebase Console -> Build -> Storage -> Click 'Get Started'.");
    } else if (err.code === 'storage/unauthorized') {
      console.log("  >>> DIAGNOSIS: Storage rules require authentication or are blocking uploads.");
      console.log("  >>> ACTION: Go to Firebase Console -> Storage -> Rules tab -> allow read, write: if request.auth != null; (or true for test).");
    }
  }

  console.log("\n[3/3] Testing Firebase Authentication Endpoint...");
  try {
    console.log(" -> Checking Auth service endpoint reachability...");
    // Attempting dummy login to verify Auth API endpoint responds
    await signInWithEmailAndPassword(auth, "diagnostics_probe@studyvault.internal", "WrongPassword123!");
  } catch (err) {
    if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
      console.log(" ✔ AUTH ENDPOINT REACHABLE: Auth service responded accurately with code:", err.code);
      console.log(" ---> FIREBASE AUTHENTICATION ENDPOINT IS WORKING! <---");
    } else if (err.code === 'auth/operation-not-allowed') {
      console.log(" ✖ AUTH PROVIDER DISABLED: Email/Password provider is not enabled in Firebase Console.");
      console.log("  >>> ACTION: Go to Firebase Console -> Authentication -> Sign-in method -> Enable 'Email/Password'.");
    } else {
      console.log("  Auth status response:", err.code || err.message);
    }
  }

  console.log("\n=========================================");
  console.log("TEST COMPLETED");
  console.log("=========================================\n");
  process.exit(0);
}

testAll().catch((e) => {
  console.error("Unexpected test failure:", e);
  process.exit(1);
});
