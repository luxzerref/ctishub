export type BootstrapFailureStage =
  | "check_existing_user"
  | "hash_password"
  | "check_role"
  | "create_role"
  | "create_user"
  | "write_audit"
  | "commit_transaction";

export class AdministratorBootstrapError extends Error {
  constructor(
    readonly stage: BootstrapFailureStage,
    readonly internalCode: string,
    readonly prismaCode?: string,
  ) {
    super("Administrator bootstrap operation failed.");
    this.name = "AdministratorBootstrapError";
  }
}
