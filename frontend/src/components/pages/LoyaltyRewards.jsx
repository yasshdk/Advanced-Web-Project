import React from "react";

export default function LoyaltyRewards({
  loyaltyCount = 0,
  rewardsAvailable = 0,
}) {
  const progress = loyaltyCount % 10;
  const remaining = 10 - progress;

  return (
    <div className="row mb-4">
      <div className="col-md-12">
        <div className="card bg-dark border-secondary shadow-sm">
          <div className="card-body p-4">
            <h4 className="text-warning mb-3">🎁 Loyalty Rewards</h4>

            <div className="mb-3">
              <span className="text-light">Available rewards: </span>
              <span className="text-warning fw-bold fs-4">
                {rewardsAvailable}
              </span>
            </div>

            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="text-light">Tickets collected</span>

              <span className="text-warning fw-bold">{progress} / 10</span>
            </div>

            <div
              className="progress mb-3"
              style={{ height: "10px", backgroundColor: "#444" }}
            >
              <div
                className="progress-bar bg-success"
                style={{ width: `${progress * 10}%` }}
              />
            </div>

            <p className="text-light mb-1">
              {progress === 0
                ? "Start collecting tickets to earn your next reward!"
                : `${remaining} more ${
                    remaining === 1 ? "ticket" : "tickets"
                  } until your next reward!`}
            </p>

            <small className="text-muted">
              Every 10th public screening ticket gives you 50% off. Child
              tickets count too!
            </small>
          </div>
        </div>
      </div>
    </div>
  );
}
