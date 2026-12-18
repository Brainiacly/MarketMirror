export class Config {
  static API_ORIGIN = "https://142.44.240.172";

  static apiUrl(path) {
    return Config.API_ORIGIN + path;
  }
}
