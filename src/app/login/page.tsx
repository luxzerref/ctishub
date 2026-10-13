import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return (
    <>
      <div className="section-heading">
        <div>
          <span className="eyebrow">INTERNAL ACCESS</span>
          <h1>Authentication</h1>
          <p>Masuk menggunakan akun CTIS yang telah diprovisioning.</p>
        </div>
      </div>
      <LoginForm />
    </>
  );
}
