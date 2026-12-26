import Image from "next/image";
import React from "react";

interface GoogleButtonProps {
  onClick?: React.MouseEventHandler<HTMLButtonElement> | undefined;
}

const GoogleButton = ({onClick}: GoogleButtonProps) => {
  return (
    <button
      type="button"
      aria-label="Google"
      className="login-button d-flex justify-content-center align-items-center"
      onClick={onClick}
    >
      <div className="login-button-icon d-flex justify-content-center align-items-center">
        <Image width={28} height={28} alt="" src="/icons/google.svg" />
      </div>
    </button>
  );
};

export default GoogleButton;
