import {getFirestore, collection, getDocs} from "firebase/firestore";

import {DesignPreference} from "interfaces/DesignPreferences";

const PATH = "designPreferences";

export const getDesignPreferences = async (): Promise<
  DesignPreference[] | null
> => {
  const preferencesCollection = collection(getFirestore(), PATH);

  return await getDocs(preferencesCollection).then((snapshot) => {
    if (snapshot.empty) return null;

    return snapshot.docs.map((doc) => doc.data() as DesignPreference);
  });
};
