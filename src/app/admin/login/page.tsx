import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth-server";
import { adminUrl } from "@/lib/urls";

export const dynamic = "force-dynamic";

/**
 * Página vacía a la que el middleware reescribe cualquier ruta del panel cuando no hay sesión.
 * El layout del admin muestra el formulario de acceso; aquí no se carga ningún dato.
 */
export default function AdminLoginPage() {
  if (requireAdminSession()) redirect(adminUrl(""));
  return null;
}
