import Swal from "sweetalert2";

export const loginWithGoogleAlert = () => {
  Swal.fire({
    icon: "warning",
    title: "You are logged as anonymous",
    text: "Please sign in with Google to give us feedback",
    heightAuto: false
  });
};

export const loadingAlert = (title: string) => {
  Swal.fire({
    title: title,
    heightAuto: false
  });
  Swal.showLoading();
};
