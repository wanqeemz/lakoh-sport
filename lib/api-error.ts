// Kelas ralat API: menyimpan mesej, kod status HTTP dan butiran ralat dari backend.
export type ApiErrorResponse = {
  success: false;
  message: string;
  errors?: {
    path: string[];
    message: string;
  }[];
};

export class ApiError extends Error {
  status: number;
  details?: ApiErrorResponse;

  constructor(
    message: string,
    status: number,
    details?: ApiErrorResponse
  ) {
    super(message);

    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}