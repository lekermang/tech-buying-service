import { useLocation, useNavigate } from "react-router-dom";
import { EMPLOYEE_AUTH_URL } from "@/pages/staff.types";
import { pathKey, scopeFor } from "./commands";
import { Controller, VerifiedStaff } from "./Surface";

export function StaffAtom(props: { token?: string; role?: string; blocked?: boolean }) {
  const path = pathKey(useLocation().pathname);
  const navigate = useNavigate();
  return <VerifiedStaff {...props} path={path} navigate={navigate} authUrl={EMPLOYEE_AUTH_URL} />;
}

export function AtomHost() {
  const path = pathKey(useLocation().pathname);
  const navigate = useNavigate();
  if (path === "/staff") return null;
  if (scopeFor(path) === "staff") return <StaffAtom key={path} />;
  return <Controller path={path} navigate={navigate} allowed />;
}
