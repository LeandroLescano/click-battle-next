import {getAuth} from "firebase-admin/auth";
import {createTransport} from "nodemailer";

import {EmailTemplate} from "components/EmailTemplate";
import {handleFeedback} from "lib/feedback";
import {customInitApp} from "lib/firebase-admin-config";

export async function POST(request: Request) {
  return handleFeedback(request, {
    verify: async (token) => {
      customInitApp();
      return getAuth().verifyIdToken(token);
    },
    deliver: async ({author, message}) => {
      if (
        process.env.NODE_ENV === "development" ||
        process.env.FIREBASE_AUTH_EMULATOR_HOST
      ) {
        throw new Error("Email delivery is disabled in Firebase emulators");
      }
      const transporter = createTransport({
        service: "gmail",
        auth: {
          user: process.env.REACT_APP_EMAIL,
          pass: process.env.REACT_APP_PASSWORD
        }
      });

      await transporter.sendMail({
        from: process.env.REACT_APP_EMAIL,
        to: "leandrolescano11@gmail.com",
        subject: `Click Battle - New message from ${author}`,
        html: EmailTemplate({author, message})
      });
    }
  });
}
