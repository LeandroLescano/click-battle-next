import {DEFAULT_VALUES} from "resources/constants";

export const adjustRoomSettings = <
  T extends {timer: number; maxUsers: number}
>({
  settings: draft,
  maxUsers
}: {
  settings: T;
  maxUsers: number;
}): T => {
  const settings = {...draft};
  if (settings.timer) {
    if (settings.timer < DEFAULT_VALUES.MIN_TIMER)
      settings.timer = DEFAULT_VALUES.MIN_TIMER;
    if (settings.timer > DEFAULT_VALUES.MAX_TIMER)
      settings.timer = DEFAULT_VALUES.MAX_TIMER;
  }

  if (settings.maxUsers) {
    if (settings.maxUsers > maxUsers) settings.maxUsers = maxUsers;
    if (settings.maxUsers < DEFAULT_VALUES.MIN_USERS)
      settings.maxUsers = DEFAULT_VALUES.MIN_USERS;
  }

  return settings;
};
