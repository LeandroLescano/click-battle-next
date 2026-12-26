// Match the local CLI project, even when a production .env is present.
export const emulatorConfig = {
  apiKey: "demo-click-battle-offline",
  authDomain: "demo-click-battle-rules.firebaseapp.com",
  databaseURL: "https://demo-click-battle-rules-default-rtdb.firebaseio.com",
  projectId: "demo-click-battle-rules",
  storageBucket: "demo-click-battle-rules.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:demo987654321"
};

export const firebaseConfig =
  process.env.NODE_ENV === "development"
    ? emulatorConfig
    : {
        apiKey: process.env.apiKey,
        authDomain: process.env.authDomain,
        databaseURL: process.env.databaseURL,
        projectId: process.env.projectId,
        storageBucket: process.env.storageBucket,
        messagingSenderId: process.env.messagingSenderId,
        appId: process.env.appId,
        measurementId: process.env.measurementId
      };
