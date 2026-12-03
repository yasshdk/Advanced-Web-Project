const {
  createPrivateScreeningRequest,
  getAllPrivateScreeningRequests,
  getEligibleEarlyPrivateScreeningRequests,
  updatePrivateScreeningStatus,
  createPrivateScreeningInvoice,
  getPrivateScreeningInvoice,
  markPrivateScreeningInvoiceSent,
  markPrivateScreeningInvoicePaid,
} = require("../../models/privateScreening");

describe("Private Screening Model", () => {
  let pool;
  let client;

  const validRequest = {
    auditoriumId: "oulu-pohjola",
    movieId: 123,
    requestedMovieTitle: "Test Movie",
    preferredDate: "2099-12-20",
    preferredStartTime: "18:00",
    guestCount: 30,
    companyName: "Test Company",
    contactPerson: "Test Person",
    email: "test@example.com",
    phone: "0401234567",
    location: "Oulu",
    yTunnus: "1234567-8",
    cateringType: "none",
    earlyDateRequested: false,
    additionalNotes: "",
  };

  beforeEach(() => {
    client = {
      query: jest.fn(),
      release: jest.fn(),
    };

    pool = {
      query: jest.fn(),
      connect: jest.fn().mockResolvedValue(client),
    };
  });

  describe("createPrivateScreeningRequest", () => {
    it("should create a valid normal screening request", async () => {
      pool.query
        .mockResolvedValueOnce({
          rows: [{ tmdb_id: 123, title: "Test Movie" }],
        })
        .mockResolvedValueOnce({
          rows: [{ id: "oulu-pohjola", name: "Oulu Pohjola", capacity: 100 }],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 1, status: "pending" }],
        });

      const result = await createPrivateScreeningRequest(pool, validRequest);

      expect(result.status).toBe("pending");
      expect(pool.query).toHaveBeenCalledTimes(3);

      const insertCall = pool.query.mock.calls[2];
      expect(insertCall[0]).toContain(
        "INSERT INTO public.private_screening_requests",
      );
      expect(insertCall[1][3]).toBe(validRequest.preferredDate);
      expect(insertCall[1][15]).toBe(false);
    });

    it("should create an early-date request without a preferred date", async () => {
      pool.query
        .mockResolvedValueOnce({
          rows: [{ tmdb_id: 123, title: "Test Movie" }],
        })
        .mockResolvedValueOnce({
          rows: [{ id: "oulu-pohjola", name: "Oulu Pohjola", capacity: 100 }],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 2, status: "pending" }],
        });

      const result = await createPrivateScreeningRequest(pool, {
        ...validRequest,
        preferredDate: null,
        earlyDateRequested: true,
      });

      expect(result.status).toBe("pending");

      const insertValues = pool.query.mock.calls[2][1];
      expect(insertValues[3]).toBeNull();
      expect(insertValues[15]).toBe(true);
    });

    it("should reject an invalid movie ID", async () => {
      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          movieId: "invalid",
        }),
      ).rejects.toMatchObject({
        message: "Please select a valid movie.",
        status: 400,
      });

      expect(pool.query).not.toHaveBeenCalled();
    });

    it("should reject a movie that does not exist or is inactive", async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        createPrivateScreeningRequest(pool, validRequest),
      ).rejects.toMatchObject({
        status: 400,
      });

      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    it("should reject an invalid location", async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ tmdb_id: 123 }],
      });

      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          location: "Helsinki",
        }),
      ).rejects.toMatchObject({
        message: "Please select Oulu or Tampere.",
        status: 400,
      });
    });

    it("should reject an auditorium that does not exist", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({ rows: [] });

      await expect(
        createPrivateScreeningRequest(pool, validRequest),
      ).rejects.toMatchObject({
        message: "Selected theater does not exist.",
        status: 404,
      });
    });

    it("should reject guest counts below 20", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({
          rows: [{ capacity: 100 }],
        });

      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          guestCount: 19,
        }),
      ).rejects.toMatchObject({
        status: 400,
      });
    });

    it("should reject guest counts above auditorium capacity", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({
          rows: [{ capacity: 25 }],
        });

      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          guestCount: 30,
        }),
      ).rejects.toMatchObject({
        message: "This theater can accommodate up to 25 guests.",
        status: 400,
      });
    });

    it("should reject a normal request without a valid preferred date", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({
          rows: [{ capacity: 100 }],
        });

      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          preferredDate: null,
        }),
      ).rejects.toMatchObject({
        message: "Please select a valid preferred date.",
        status: 400,
      });
    });

    it("should reject a normal request less than 15 days ahead", async () => {
      const today = new Date();
      const nearDate = new Date(
        Date.UTC(
          today.getUTCFullYear(),
          today.getUTCMonth(),
          today.getUTCDate() + 14,
        ),
      )
        .toISOString()
        .slice(0, 10);

      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({
          rows: [{ capacity: 100 }],
        });

      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          preferredDate: nearDate,
        }),
      ).rejects.toMatchObject({
        message: "Please request a date at least 15 days in advance.",
        status: 400,
      });
    });

    it("should reject an invalid start time", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({
          rows: [{ capacity: 100 }],
        });

      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          preferredStartTime: "25:90",
        }),
      ).rejects.toMatchObject({
        message: "Invalid start time.",
        status: 400,
      });
    });

    it("should reject an invalid catering option", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({
          rows: [{ capacity: 100 }],
        });

      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          cateringType: "invalid",
        }),
      ).rejects.toMatchObject({
        status: 400,
      });
    });

    it("should reject an invalid email address", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({
          rows: [{ capacity: 100 }],
        });

      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          email: "invalid-email",
        }),
      ).rejects.toMatchObject({
        message: "Please provide a valid email address.",
        status: 400,
      });
    });

    it("should reject an invalid Finnish business ID", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({
          rows: [{ capacity: 100 }],
        });

      await expect(
        createPrivateScreeningRequest(pool, {
          ...validRequest,
          yTunnus: "12345678",
        }),
      ).rejects.toMatchObject({
        status: 400,
      });
    });

    it("should save refreshments as true when catering is selected", async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [{ tmdb_id: 123 }] })
        .mockResolvedValueOnce({
          rows: [{ capacity: 100 }],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 3, status: "pending" }],
        });

      await createPrivateScreeningRequest(pool, {
        ...validRequest,
        cateringType: "refreshments",
      });

      expect(pool.query.mock.calls[2][1][10]).toBe(true);
    });
  });

  describe("getAllPrivateScreeningRequests", () => {
    it("should return all screening requests", async () => {
      const requests = [{ id: 1 }, { id: 2 }];
      pool.query.mockResolvedValueOnce({ rows: requests });

      await expect(getAllPrivateScreeningRequests(pool)).resolves.toEqual(
        requests,
      );
    });
  });

  describe("getEligibleEarlyPrivateScreeningRequests", () => {
    it("should return eligible early requests", async () => {
      const requests = [{ id: 1, screening_date: "2099-12-20" }];
      pool.query.mockResolvedValueOnce({ rows: requests });

      await expect(
        getEligibleEarlyPrivateScreeningRequests(pool),
      ).resolves.toEqual(requests);

      expect(pool.query.mock.calls[0][0]).toContain(
        "early_date_requested = TRUE",
      );
      expect(pool.query.mock.calls[0][0]).not.toContain("i.status = 'paid'");
    });
  });

  describe("createPrivateScreeningInvoice", () => {
    const invoiceRequest = {
      id: 1,
      status: "pending",
      early_date_requested: false,
      preferred_date: "2099-12-20",
      preferred_start_time: "18:00",
    };

    function setupInvoiceTransaction() {
      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [invoiceRequest] })
        .mockResolvedValueOnce({ rows: [] }) // Existing invoice check
        .mockResolvedValueOnce({ rows: [{ id: 10 }] }) // Invoice number
        .mockResolvedValueOnce({
          rows: [
            {
              id: 10,
              invoice_number: "INV-2026-001",
              status: "unsent",
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }); // COMMIT
    }

    it("should create an invoice for a pending request", async () => {
      setupInvoiceTransaction();

      const result = await createPrivateScreeningInvoice(
        pool,
        1,
        1000,
        25.5,
        "2099-12-01",
        "2099-12-20",
        "18:00",
      );

      expect(result.status).toBe("unsent");
      expect(client.query).toHaveBeenCalledWith("BEGIN");
      expect(client.query).toHaveBeenCalledWith("COMMIT");
      expect(client.release).toHaveBeenCalled();
    });

    it("should reject when the request does not exist", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }); // Request not found

      await expect(
        createPrivateScreeningInvoice(
          pool,
          99,
          1000,
          25,
          "2099-12-01",
          "2099-12-20",
          "18:00",
        ),
      ).rejects.toMatchObject({
        message: "Private screening request not found.",
        status: 404,
      });

      expect(client.query).toHaveBeenCalledWith("ROLLBACK");
      expect(client.release).toHaveBeenCalled();
    });

    it("should reject a duplicate invoice", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [invoiceRequest] }) // Request exists
        .mockResolvedValueOnce({ rows: [{ id: 5 }] }); // Invoice exists

      await expect(
        createPrivateScreeningInvoice(
          pool,
          1,
          1000,
          25,
          "2099-12-01",
          "2099-12-20",
          "18:00",
        ),
      ).rejects.toMatchObject({
        message: "An invoice already exists for this request.",
        status: 409,
      });
    });

    it("should reject a negative invoice price", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [invoiceRequest] }) // Request exists
        .mockResolvedValueOnce({ rows: [] }); // No existing invoice

      await expect(
        createPrivateScreeningInvoice(
          pool,
          1,
          -1,
          25,
          "2099-12-01",
          "2099-12-20",
          "18:00",
        ),
      ).rejects.toMatchObject({
        message: "Invalid invoice price or VAT rate.",
        status: 400,
      });
    });

    it("should reject an invalid invoice due date", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [invoiceRequest] }) // Request exists
        .mockResolvedValueOnce({ rows: [] }); // No existing invoice

      await expect(
        createPrivateScreeningInvoice(
          pool,
          1,
          1000,
          25,
          "bad-date",
          "2099-12-20",
          "18:00",
        ),
      ).rejects.toMatchObject({
        status: 400,
      });
    });

    it("should release the database client after validation failure", async () => {
      client.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [invoiceRequest] }) // Request exists
        .mockResolvedValueOnce({ rows: [] }); // No existing invoice

      await expect(
        createPrivateScreeningInvoice(
          pool,
          1,
          -1,
          25,
          "2099-12-01",
          "2099-12-20",
          "18:00",
        ),
      ).rejects.toThrow();

      expect(client.release).toHaveBeenCalled();
    });
  });

  describe("getPrivateScreeningInvoice", () => {
    it("should return the invoice", async () => {
      const invoice = { id: 10, status: "sent" };
      pool.query.mockResolvedValueOnce({ rows: [invoice] });

      await expect(getPrivateScreeningInvoice(pool, 1)).resolves.toEqual(
        invoice,
      );
    });

    it("should return 404 when the invoice does not exist", async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(getPrivateScreeningInvoice(pool, 1)).rejects.toMatchObject({
        message: "Invoice not found.",
        status: 404,
      });
    });
  });

  describe("markPrivateScreeningInvoiceSent", () => {
    it("should mark an unsent invoice as sent", async () => {
      const invoice = { id: 10, status: "sent" };
      pool.query.mockResolvedValueOnce({ rows: [invoice] });

      await expect(markPrivateScreeningInvoiceSent(pool, 10)).resolves.toEqual(
        invoice,
      );
    });

    it("should reject an invoice that cannot be marked as sent", async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        markPrivateScreeningInvoiceSent(pool, 10),
      ).rejects.toMatchObject({
        message: "Invoice not found, already sent, or already paid.",
        status: 409,
      });
    });
  });

  describe("markPrivateScreeningInvoicePaid", () => {
    it("should mark a sent invoice as paid", async () => {
      const invoice = { id: 10, status: "paid" };
      pool.query.mockResolvedValueOnce({ rows: [invoice] });

      await expect(markPrivateScreeningInvoicePaid(pool, 10)).resolves.toEqual(
        invoice,
      );
    });

    it("should reject an invoice that has not been sent", async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      await expect(markPrivateScreeningInvoicePaid(pool, 10)).rejects.toThrow(
        "Invoice not found or has not been sent",
      );
    });
  });
});
