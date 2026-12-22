/** What wrangler.jsonc gives the Worker, plus optional settings. */
declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import('./worker');
    durableNamespaces: 'GameRoom';
  }
  interface Env {
    ROOMS: DurableObjectNamespace<import('./gameroom').GameRoom>;
    ASSETS: Fetcher;
    /**
     * Address for the QR code when it differs from the address of the big screen, which is
     * the case when the game runs on a laptop. Set by `npm run play`.
     */
    JOIN_ORIGIN?: string;
    /** Optional password for opening rooms: `npx wrangler secret put HOST_KEY`. */
    HOST_KEY?: string;
  }
}
interface Env extends Cloudflare.Env {}
