import "dotenv/config";
import { createApp } from "./app";

const app = createApp();
const PORT = process.env.PORT ?? 5000;

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`SRMS backend listening on port ${PORT}`);
});
