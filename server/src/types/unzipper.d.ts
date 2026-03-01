declare module 'unzipper' {
  interface File {
    path: string;
    type: string;
    buffer(): Promise<Buffer>;
  }
  interface Directory {
    files: File[];
  }
  export const Open: {
    file(path: string): Promise<Directory>;
  };
}
