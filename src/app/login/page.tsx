import { LoginForm } from "@/components/auth/login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ reason?: string }>;
}) {
  const params = await searchParams;
  const sessionChanged = params?.reason === "access-changed";
  return (
    <>
      <div className="section-heading">
        <div>
          <span className="eyebrow">INTERNAL ACCESS</span>
          <h1>Authentication</h1>
          <p>Masuk menggunakan akun CTIS yang telah diprovisioning.</p>
        </div>
      </div>
      {sessionChanged ? (
        <p className="session-login-notice" role="status">
          Sesi sebelumnya telah berakhir karena perubahan hak akses atau status akun.
          Silakan login kembali untuk melanjutkan.
        </p>
      ) : null}
      <LoginForm />
    </>
  );
}
