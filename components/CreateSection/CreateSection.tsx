import {Spinner} from "react-bootstrap";
import {useTranslation} from "react-i18next";

import {useRoomCreation} from "hooks/useRoomCreation";
import {AVAILABLE_TIMES, DEFAULT_VALUES} from "resources/constants";
import {range} from "utils/numbers";

const CreateSection = () => {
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
  return (
    <>
      <h1 className="text-center mb-4 text-3xl font-tiny5 normal-case">
        Click Battle!
      </h1>
      <button
        className="btn-click mb-3 mb-md-5 d-flex justify-content-center align-items-center"
        disabled={!ready}
        onClick={handleCreate}
      >
        <span className={creating ? "opacity-0" : ""}>{t("Create game")}</span>
        <Spinner
          className={`position-absolute ${!creating ? "opacity-0" : ""}`}
        />
      </button>
      {slow && (
        <p role="status" className="mt-2 text-sm font-medium">
          {t("Waiting for the server to confirm your room.")}
        </p>
      )}
      <span>{t("Insert room name")}</span>
      <input
        type="text"
        className="form-name mb-2"
        aria-label={t("Room name")}
        value={room.name ?? ""}
        onChange={(ref) => handleUpdateRoom({name: ref.target.value})}
        placeholder={
          gameUser?.username
            ? t("Name's room", {name: gameUser.username})
            : t("Room name")
        }
      />
      <span>{t("Insert room password (OP)")}</span>
      <input
        type="password"
        className="form-name mb-2"
        aria-label={t("Password")}
        value={room?.password || ""}
        onChange={(ref) => handleUpdateRoom({password: ref.target.value})}
        placeholder={t("Password")}
      />
      <span>{t("Max number of users")}</span>
      <select
        className="form-name mb-2"
        aria-label={t("Max number of users")}
        value={room?.maxUsers}
        onChange={(ref) =>
          handleUpdateRoom({maxUsers: Number(ref.target.value)})
        }
      >
        {[...Array.from(range(DEFAULT_VALUES.MIN_USERS, capacity + 1))].map(
          (val, i) => (
            <option key={i} value={val}>
              {val}
            </option>
          )
        )}
      </select>
      <span>{t("Timer")}</span>
      <select
        className="form-name mb-2"
        aria-label={t("Timer")}
        value={room?.timer}
        onChange={(ref) => handleUpdateRoom({timer: Number(ref.target.value)})}
      >
        {AVAILABLE_TIMES.map((val, i) => (
          <option key={i} value={val}>
            {val}
          </option>
        ))}
      </select>
    </>
  );
};

export default CreateSection;
