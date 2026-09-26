/**
 * Страница `/register` — серверный враппер (SEO-title) + сплит-layout
 * с клиентской формой регистрации.
 */
import type { Metadata } from "next";
import { AuthLayout } from "@/features/auth/AuthLayout";
import { RegisterForm } from "@/features/auth/RegisterForm";

export const metadata: Metadata = {
  title: "Регистрация — OpenSea",
};

export default function RegisterPage() {
  return (
    <div className="container">
      <AuthLayout variant="register">
        <RegisterForm />
      </AuthLayout>
    </div>
  );
}
