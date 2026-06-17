import { StorageService } from "./services/Storage.js";
import { CLIManager } from "./cli/Menu.js";

async function bootstrap(): Promise<void> {
  const storage = new StorageService();
  const cli = new CLIManager(storage);
  await cli.run();
}

bootstrap().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
