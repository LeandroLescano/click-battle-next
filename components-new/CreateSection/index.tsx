import {useTranslation} from "react-i18next";

import {Button} from "components-new/Button";
import {GameModeSelection} from "components-new/GameModeSelection";
import {Input} from "components-new/Input";
import {Select} from "components-new/Select";
import {useRoomCreation} from "hooks/useRoomCreation";
import {DEFAULT_GAME_MODE, isReactionMode} from "lib/game/gameModes";
import {AVAILABLE_TIMES, DEFAULT_VALUES} from "resources/constants";
import {range} from "utils/numbers";

export const CreateSection = () => {
  const {t} = useTranslation();
  const {
    creating,
    ready,
    slow,
    gameUser,
    room,
    capacity,
    handleCreate,
    handleUpdateRoom
  } = useRoomCreation();
  const selectedGameMode = room.gameMode || DEFAULT_GAME_MODE;
  const showTimerField = !isReactionMode(selectedGameMode);
  return (
    <>
      <h2 className="sr-only lg:not-sr-only text-2xl md:text-4xl font-extrabold self-start text-primary-600 dark:text-primary-100">
        {t("Create your own room")}
      </h2>
      <div className="flex w-full flex-col gap-2 md:gap-5">
        <GameModeSelection
          onSelect={(gameMode) => handleUpdateRoom({gameMode})}
          selectedGameMode={selectedGameMode}
        />
        <div className="flex flex-col justify-start pr-1 md:flex-1 md:justify-end">
          <div className="grid w-full grid-cols-1 items-end gap-x-3 md:grid-cols-2">
            <Input
              label={t("Insert room name")}
              labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
              type="text"
              className="mb-1 h-11 md:mb-2 md:h-12 text-base md:text-lg min-w-0"
              containerClassName="flex-1"
              data-label="Room name"
              value={room.name ?? ""}
              onChange={(ref) => handleUpdateRoom({name: ref.target.value})}
              placeholder={
                gameUser?.username
                  ? t("Name's room", {name: gameUser.username})
                  : t("Room name")
              }
            />
            <Input
              label={t("Insert room password (op)")}
              labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
              type="password"
              className="mb-1 h-11 md:mb-2 md:h-12 text-base md:text-lg min-w-0"
              containerClassName="flex-1"
              data-label="Password"
              value={room?.password || ""}
              onChange={(ref) => handleUpdateRoom({password: ref.target.value})}
              placeholder={t("Password")}
            />
          </div>
          <div className="grid grid-cols-2 gap-3 w-full">
            <Select
              label={t("Max number of users")}
              labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
              className="mb-1 h-11 md:mb-2 md:h-12 text-base md:text-lg min-w-0"
              containerClassName="min-w-0"
              data-label="Max number of users"
              value={room?.maxUsers}
              onChange={(ref) =>
                handleUpdateRoom({maxUsers: Number(ref.target.value)})
              }
            >
              {[
                ...Array.from(range(DEFAULT_VALUES.MIN_USERS, capacity + 1))
              ].map((val, i) => (
                <option key={i} value={val}>
                  {val}
                </option>
              ))}
            </Select>
            {showTimerField ? (
              <Select
                label={t("Timer")}
                labelClassName="text-primary-500 dark:text-primary-200 text-base md:text-lg"
                className="mb-1 h-11 md:mb-2 md:h-12 text-base md:text-lg min-w-0"
                containerClassName="min-w-0"
                data-label="Timer"
                value={room?.timer}
                onChange={(ref) =>
                  handleUpdateRoom({timer: Number(ref.target.value)})
                }
              >
                {AVAILABLE_TIMES.map((val, i) => (
                  <option key={i} value={val}>
                    {val}
                  </option>
                ))}
              </Select>
            ) : (
              <div className="min-w-0">
                <p className="text-base font-medium leading-6 text-primary-500 dark:text-primary-200 md:text-lg">
                  {t("Timer")}
                </p>
                <div
                  className="mt-1.5 flex h-11 items-center rounded-lg border border-primary-300 bg-primary-100 px-3 text-base font-semibold text-primary-500 dark:border-white/60 dark:bg-primary-700 dark:text-primary-200 md:mt-3 md:h-12 md:px-6 md:text-lg"
                  data-testid="reaction-no-timer"
                >
                  <span className="md:hidden">{t("No timer")}</span>
                  <span className="hidden md:inline">
                    {t("Reaction Battle has no timer")}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="pl-1 md:pl-0 md:mt-2">
          <Button
            className="self-start min-h-12 w-full text-xl md:text-3xl p-2 lg:p-3 leading-none overflow-visible"
            disabled={!ready}
            onClick={handleCreate}
            loading={creating}
            loadingText="Creating..."
          >
            {t("Create game")}
          </Button>
          {slow && (
            <p role="status" className="mt-2 text-sm font-medium">
              {t("Waiting for the server to confirm your room.")}
            </p>
          )}
        </div>
      </div>
    </>
  );
};
