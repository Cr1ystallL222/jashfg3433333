/**
 * Страница `/login` — серверный враппер (SEO-title) + сплит-layout
 * с клиентской формой входа.
 */
import type { Metadata } from "next";
import { AuthLayout } from "@/features/auth/AuthLayout";
import { LoginForm } from "@/features/auth/LoginForm";

export const metadata: Metadata = {
  title: "Вход — OpenSea",
};

export default function LoginPage() {
  return (
    <div className="container">
      <AuthLayout variant="login">
        <LoginForm />
      </AuthLayout>
    </div>
  );
}
