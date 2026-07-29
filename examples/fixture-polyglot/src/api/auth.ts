export interface Credentials {
  username: string;
  password: string;
}

export class AuthService {
  login(creds: Credentials): { token: string } {
    return { token: "fixture-token" };
  }

  refresh(token: string): { token: string } {
    return { token: "fixture-refreshed-token" };
  }
}

export function requireAuth(token: string | undefined): boolean {
  return !!token;
}
