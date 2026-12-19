import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAsFXJSv-pZ7inu9nqCIInaNDxUkklc9LU",
  authDomain: "dakar-2027.firebaseapp.com",
  projectId: "dakar-2027",
  storageBucket: "dakar-2027.firebasestorage.app",
  messagingSenderId: "434536998220",
  appId: "1:434536998220:web:366a2c2e0ce28f1d769be9"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
