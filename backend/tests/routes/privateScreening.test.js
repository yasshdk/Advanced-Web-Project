const request = require("supertest");
const express = require("express");

jest.mock("../../models/privateScreening", () => ({
  createPrivateScreeningRequest: jest.fn(),
  getAllPrivateScreeningRequests: jest.fn(),
  getEligibleEarlyPrivateScreeningRequests: jest.fn(),
  updatePrivateScreeningStatus: jest.fn(),
  createPrivateScreeningInvoice: jest.fn(),
  getPrivateScreeningInvoice: jest.fn(),
  markPrivateScreeningInvoicePaid: jest.fn(),
}));

jest.mock("../../services/emailService", () => ({
  sendPrivateScreeningInvoiceEmail: jest.fn(),
  sendPrivateScreeningConfirmationEmail: jest.fn(),
}));

const privateScreeningModel = require("../../models/privateScreening");
const emailService = require("../../services/emailService");
const createPrivateScreeningRouter = require("../../routes/privateScreening");

let app;
let pool;
let client;

const adminSession = {
  userId: 1,
  role: "admin",
};

const validRequest = {
  auditoriumId: "oulu-pohjola",
  movieId: 123,
  requestedMovieTitle: "Test Movie",
  preferredDate: "2027-01-15",
  preferredStartTime: "18:00",
  guestCount: 30,
  companyName: "Example Oy",
  contactPerson: "John Smith",
  email: "john@example.com",
  phone: "0401234567",
  location: "Oulu",
  yTunnus: "1234567-8",
  cateringType: "none",
  earlyDateRequested: false,
  additionalNotes: "",
};

const sampleRequest = {
  id: 1,
  ...validRequest,
  status: "pending",
};

const sampleInvoice = {
  id: 10,
  private_screening_request_id: 1,
  status: "unsent",
  price: 250,
};

function setupApp(session = adminSession) {
  pool = {
    query: jest.fn().mockResolvedValue({
      rows: [{ tmdb_id: 123, title: "Test Movie" }],
    }),
    connect: jest.fn(),
  };

  client = {
    query: jest.fn(),
    release: jest.fn(),
  };

  pool.connect.mockResolvedValue(client);

  app = express();
  app.use(express.json());

  app.use((req, res, next) => {
    req.session = session;
    next();
  });

  app.use("/api/private-screenings", createPrivateScreeningRouter(pool));
}

beforeEach(() => {
  jest.clearAllMocks();
  setupApp();

  privateScreeningModel.createPrivateScreeningRequest.mockResolvedValue(
    sampleRequest,
  );

  privateScreeningModel.getAllPrivateScreeningRequests.mockResolvedValue([
    sampleRequest,
  ]);

  privateScreeningModel.getEligibleEarlyPrivateScreeningRequests.mockResolvedValue(
    [],
  );

  privateScreeningModel.updatePrivateScreeningStatus.mockResolvedValue({
    ...sampleRequest,
    status: "approved",
  });

  privateScreeningModel.createPrivateScreeningInvoice.mockResolvedValue(
    sampleInvoice,
  );

  privateScreeningModel.getPrivateScreeningInvoice.mockResolvedValue(
    sampleInvoice,
  );

  privateScreeningModel.markPrivateScreeningInvoicePaid.mockResolvedValue({
    ...sampleInvoice,
    status: "paid",
  });

  emailService.sendPrivateScreeningInvoiceEmail.mockResolvedValue({
    provider: "test",
    messageId: "email-test-123",
  });

  emailService.sendPrivateScreeningConfirmationEmail.mockResolvedValue({
    messageId: "confirmation-test-123",
  });
});

describe("Private Screening API", () => {
  describe("POST /requests", () => {
    it("should create a normal private screening request", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send(validRequest);

      expect(res.statusCode).toBe(201);

      expect(res.body.message).toMatch(/submitted successfully/i);

      expect(
        privateScreeningModel.createPrivateScreeningRequest,
      ).toHaveBeenCalledWith(
        pool,
        expect.objectContaining({
          movieId: 123,
          guestCount: 30,
          earlyDateRequested: false,
          preferredDate: "2027-01-15",
        }),
      );
    });

    it("should create an early-date request without a preferred date", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          preferredDate: null,
          earlyDateRequested: true,
        });

      expect(res.statusCode).toBe(201);

      expect(
        privateScreeningModel.createPrivateScreeningRequest,
      ).toHaveBeenCalledWith(
        pool,
        expect.objectContaining({
          earlyDateRequested: true,
          preferredDate: null,
        }),
      );
    });

    it("should reject missing required fields", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          companyName: "",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/required fields/i);
    });

    it("should reject an invalid movie ID", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          movieId: "invalid",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/valid movie/i);
    });

    it("should reject a movie that is not active", async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send(validRequest);

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/not exist or is not available/i);
    });

    it("should reject an invalid email", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          email: "not-an-email",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/valid email/i);
    });

    it("should reject fewer than 20 guests", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          guestCount: 19,
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/between 20 and 200/i);
    });

    it("should reject more than 200 guests", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          guestCount: 201,
        });

      expect(res.statusCode).toBe(400);
    });

    it("should reject an invalid earlier-date flag", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          earlyDateRequested: "yes",
        });

      expect(res.statusCode).toBe(400);
    });

    it("should reject a normal request without a preferred date", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          preferredDate: null,
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/preferred date/i);
    });

    it("should reject a date that is less than 15 days ahead", async () => {
      const today = new Date();
      today.setUTCDate(today.getUTCDate() + 1);

      const date = today.toISOString().slice(0, 10);

      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          preferredDate: date,
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/15 days/i);
    });

    it("should reject an invalid start time", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          preferredStartTime: "25:90",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/start time/i);
    });

    it("should reject an invalid location", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          location: "Helsinki",
        });

      expect(res.statusCode).toBe(400);
    });

    it("should reject an invalid catering type", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          cateringType: "invalid",
        });

      expect(res.statusCode).toBe(400);
    });

    it("should reject an invalid Finnish Business ID", async () => {
      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send({
          ...validRequest,
          yTunnus: "12345",
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/Y-tunnus/i);
    });

    it("should return 500 if request creation fails unexpectedly", async () => {
      privateScreeningModel.createPrivateScreeningRequest.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app)
        .post("/api/private-screenings/requests")
        .send(validRequest);

      expect(res.statusCode).toBe(500);
    });
  });

  describe("Admin authentication", () => {
    it("should reject users who are not logged in", async () => {
      setupApp(null);

      const res = await request(app).get(
        "/api/private-screenings/admin/requests",
      );

      expect(res.statusCode).toBe(403);
    });

    it("should reject users without admin permissions", async () => {
      setupApp({
        userId: 2,
        role: "cashier",
      });

      const res = await request(app).get(
        "/api/private-screenings/admin/requests",
      );

      expect(res.statusCode).toBe(403);
    });
  });

  describe("GET /admin/requests", () => {
    it("should return all private screening requests", async () => {
      const res = await request(app).get(
        "/api/private-screenings/admin/requests",
      );

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual([sampleRequest]);
    });

    it("should return 500 if fetching requests fails", async () => {
      privateScreeningModel.getAllPrivateScreeningRequests.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app).get(
        "/api/private-screenings/admin/requests",
      );

      expect(res.statusCode).toBe(500);
    });
  });

  describe("GET /admin/eligible-early-requests", () => {
    it("should return eligible early-date requests", async () => {
      const earlyRequest = {
        id: 5,
        company_name: "Example Oy",
        requested_movie_title: "Test Movie",
      };

      privateScreeningModel.getEligibleEarlyPrivateScreeningRequests.mockResolvedValue(
        [earlyRequest],
      );

      const res = await request(app).get(
        "/api/private-screenings/admin/eligible-early-requests",
      );

      expect(res.statusCode).toBe(200);
      expect(res.body.requests).toEqual([earlyRequest]);
    });

    it("should return 500 if fetching eligible requests fails", async () => {
      privateScreeningModel.getEligibleEarlyPrivateScreeningRequests.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app).get(
        "/api/private-screenings/admin/eligible-early-requests",
      );

      expect(res.statusCode).toBe(500);
    });
  });

  describe("PATCH /admin/requests/:id/status", () => {
    it("should approve a request and send a confirmation email", async () => {
      const res = await request(app)
        .patch("/api/private-screenings/admin/requests/1/status")
        .send({
          status: "approved",
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.request.status).toBe("approved");
      expect(res.body.confirmationEmailSent).toBe(true);

      expect(
        privateScreeningModel.updatePrivateScreeningStatus,
      ).toHaveBeenCalledWith(
        pool,
        1,
        "approved",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
      );

      expect(
        emailService.sendPrivateScreeningConfirmationEmail,
      ).toHaveBeenCalled();
    });

    it("should keep the booking approved if confirmation email fails", async () => {
      emailService.sendPrivateScreeningConfirmationEmail.mockRejectedValue(
        new Error("Email service unavailable"),
      );

      const res = await request(app)
        .patch("/api/private-screenings/admin/requests/1/status")
        .send({
          status: "approved",
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.request.status).toBe("approved");
      expect(res.body.confirmationEmailSent).toBe(false);
    });

    it("should update a request without sending a confirmation email", async () => {
      privateScreeningModel.updatePrivateScreeningStatus.mockResolvedValue({
        ...sampleRequest,
        status: "rejected",
      });

      const res = await request(app)
        .patch("/api/private-screenings/admin/requests/1/status")
        .send({
          status: "rejected",
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.confirmationEmailSent).toBe(false);

      expect(
        emailService.sendPrivateScreeningConfirmationEmail,
      ).not.toHaveBeenCalled();
    });

    it("should reject an invalid request ID", async () => {
      const res = await request(app)
        .patch("/api/private-screenings/admin/requests/abc/status")
        .send({
          status: "approved",
        });

      expect(res.statusCode).toBe(400);
    });

    it("should reject an invalid status", async () => {
      const res = await request(app)
        .patch("/api/private-screenings/admin/requests/1/status")
        .send({
          status: "pending",
        });

      expect(res.statusCode).toBe(400);
    });

    it("should return 409 when the auditorium schedule overlaps", async () => {
      privateScreeningModel.updatePrivateScreeningStatus.mockRejectedValue(
        Object.assign(new Error("Overlap"), {
          code: "23P01",
        }),
      );

      const res = await request(app)
        .patch("/api/private-screenings/admin/requests/1/status")
        .send({
          status: "approved",
        });

      expect(res.statusCode).toBe(409);
    });

    it("should return 500 if updating the request fails", async () => {
      privateScreeningModel.updatePrivateScreeningStatus.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app)
        .patch("/api/private-screenings/admin/requests/1/status")
        .send({
          status: "rejected",
        });

      expect(res.statusCode).toBe(500);
    });
  });

  describe("POST /admin/requests/:id/invoice", () => {
    it("should create an invoice", async () => {
      const res = await request(app)
        .post("/api/private-screenings/admin/requests/1/invoice")
        .send({
          price: 250,
          vatRate: 25.5,
          dueDate: "2027-01-15",
          screeningDate: "2027-01-20",
          screeningTime: "18:00",
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.invoice).toEqual(sampleInvoice);

      expect(
        privateScreeningModel.createPrivateScreeningInvoice,
      ).toHaveBeenCalledWith(
        pool,
        1,
        250,
        25.5,
        "2027-01-15",
        "2027-01-20",
        "18:00",
      );
    });

    it("should reject an invalid request ID", async () => {
      const res = await request(app)
        .post("/api/private-screenings/admin/requests/abc/invoice")
        .send({
          price: 250,
          vatRate: 25.5,
          dueDate: "2027-01-15",
        });

      expect(res.statusCode).toBe(400);
    });

    it("should return the model validation error", async () => {
      privateScreeningModel.createPrivateScreeningInvoice.mockRejectedValue(
        Object.assign(new Error("Invoice already exists"), {
          status: 409,
        }),
      );

      const res = await request(app)
        .post("/api/private-screenings/admin/requests/1/invoice")
        .send({
          price: 250,
          vatRate: 25.5,
          dueDate: "2027-01-15",
        });

      expect(res.statusCode).toBe(409);
      expect(res.body.message).toMatch(/already exists/i);
    });
  });

  describe("GET /admin/requests/:id/invoice", () => {
    it("should return an invoice", async () => {
      const res = await request(app).get(
        "/api/private-screenings/admin/requests/1/invoice",
      );

      expect(res.statusCode).toBe(200);
      expect(res.body.invoice).toEqual(sampleInvoice);
    });

    it("should reject an invalid request ID", async () => {
      const res = await request(app).get(
        "/api/private-screenings/admin/requests/abc/invoice",
      );

      expect(res.statusCode).toBe(400);
    });

    it("should return 404 if the invoice does not exist", async () => {
      privateScreeningModel.getPrivateScreeningInvoice.mockRejectedValue(
        Object.assign(new Error("Invoice not found"), {
          status: 404,
        }),
      );

      const res = await request(app).get(
        "/api/private-screenings/admin/requests/1/invoice",
      );

      expect(res.statusCode).toBe(404);
    });
  });

  describe("POST /admin/invoices/:invoiceId/send", () => {
    function setupInvoiceTransaction(invoiceRows) {
      client.query
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // BEGIN
        .mockResolvedValueOnce({
          rows: invoiceRows,
          rowCount: invoiceRows.length,
        });
    }

    it("should send an invoice email and mark the invoice as sent", async () => {
      setupInvoiceTransaction([
        {
          ...sampleInvoice,
          status: "unsent",
          email: "john@example.com",
          company_name: "Example Oy",
        },
      ]);

      client.query
        .mockResolvedValueOnce({
          rows: [{ ...sampleInvoice, status: "sent" }],
          rowCount: 1,
        })
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }); // COMMIT

      const res = await request(app).post(
        "/api/private-screenings/admin/invoices/10/send",
      );

      expect(res.statusCode).toBe(200);
      expect(res.body.message).toMatch(/accepted/i);
      expect(res.body.email.messageId).toBe("email-test-123");

      expect(emailService.sendPrivateScreeningInvoiceEmail).toHaveBeenCalled();

      expect(client.release).toHaveBeenCalled();
    });

    it("should return 404 when the invoice does not exist", async () => {
      setupInvoiceTransaction([]);

      client.query.mockResolvedValueOnce({
        rows: [],
        rowCount: 0,
      }); // ROLLBACK

      const res = await request(app).post(
        "/api/private-screenings/admin/invoices/999/send",
      );

      expect(res.statusCode).toBe(404);
      expect(client.release).toHaveBeenCalled();
    });

    it("should reject an invoice that has already been sent", async () => {
      setupInvoiceTransaction([
        {
          ...sampleInvoice,
          status: "sent",
        },
      ]);

      client.query.mockResolvedValueOnce({
        rows: [],
        rowCount: 0,
      }); // ROLLBACK

      const res = await request(app).post(
        "/api/private-screenings/admin/invoices/10/send",
      );

      expect(res.statusCode).toBe(409);

      expect(
        emailService.sendPrivateScreeningInvoiceEmail,
      ).not.toHaveBeenCalled();
    });

    it("should not mark an invoice as sent when email delivery fails", async () => {
      setupInvoiceTransaction([
        {
          ...sampleInvoice,
          status: "unsent",
        },
      ]);

      emailService.sendPrivateScreeningInvoiceEmail.mockRejectedValue(
        new Error("Email delivery failed"),
      );

      client.query.mockResolvedValueOnce({
        rows: [],
        rowCount: 0,
      }); // ROLLBACK

      const res = await request(app).post(
        "/api/private-screenings/admin/invoices/10/send",
      );

      expect(res.statusCode).toBe(502);
      expect(res.body.message).toMatch(/email delivery failed/i);

      expect(client.release).toHaveBeenCalled();
    });

    it("should reject an invalid invoice ID", async () => {
      const res = await request(app).post(
        "/api/private-screenings/admin/invoices/abc/send",
      );

      expect(res.statusCode).toBe(400);
      expect(pool.connect).not.toHaveBeenCalled();
    });
  });

  describe("POST /admin/invoices/:invoiceId/paid", () => {
    it("should mark a sent invoice as paid", async () => {
      const res = await request(app).post(
        "/api/private-screenings/admin/invoices/10/paid",
      );

      expect(res.statusCode).toBe(200);
      expect(res.body.message).toBe("Invoice marked as paid");
      expect(res.body.invoice.status).toBe("paid");

      expect(
        privateScreeningModel.markPrivateScreeningInvoicePaid,
      ).toHaveBeenCalledWith(pool, 10);
    });

    it("should reject an invalid invoice ID", async () => {
      const res = await request(app).post(
        "/api/private-screenings/admin/invoices/abc/paid",
      );

      expect(res.statusCode).toBe(400);
    });

    it("should return 400 when the invoice is not found or not sent", async () => {
      privateScreeningModel.markPrivateScreeningInvoicePaid.mockRejectedValue(
        new Error("Invoice not found or has not been sent"),
      );

      const res = await request(app).post(
        "/api/private-screenings/admin/invoices/10/paid",
      );

      expect(res.statusCode).toBe(400);
    });

    it("should return 500 if marking payment fails", async () => {
      privateScreeningModel.markPrivateScreeningInvoicePaid.mockRejectedValue(
        new Error("Database error"),
      );

      const res = await request(app).post(
        "/api/private-screenings/admin/invoices/10/paid",
      );

      expect(res.statusCode).toBe(500);
    });
  });
});
