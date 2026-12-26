import Image from "next/image";
import React from "react";

interface GithubButtonProps {
  onClick?: React.MouseEventHandler<HTMLButtonElement> | undefined;
}

const GithubButton = ({onClick}: GithubButtonProps) => {
  return (
    <button
      type="button"
      aria-label="GitHub"
      className="login-button d-flex justify-content-center align-items-center"
      onClick={onClick}
    >
      <div className="login-button-icon d-flex justify-content-center align-items-center">
        <Image width={28} height={28} alt="" src="/icons/github.svg" />
      </div>
    </button>
  );
};

export default GithubButton;
