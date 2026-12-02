/** Fixture identity shared by the session seed and the GraphQL stubs. */
export const MOCK_TOKEN = "mock-session";
export const MOCK_LINEAR_KEY = "mock-linear";

export const MOCK_USER = {
  login: "ada",
  name: "Ada Lovelace",
  id: "MDQ6VXNlcjphZGE=",
  avatarUrl:
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88"><rect width="88" height="88" fill="#1A1A1A"/><text x="44" y="56" text-anchor="middle" font-family="sans-serif" font-size="32" fill="#F5F0E0">AL</text></svg>`,
    ),
};
