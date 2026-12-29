const mongoose = require("mongoose");

const memberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ["Owner", "Admin", "Member"],
      default: "Member",
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const teamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 500,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    members: {
      type: [memberSchema],
      default: [],
    },
    revision: {
      type: Number,
      default: 0,
      min: 0,
      select: false,
    },
  },
  { timestamps: true }
);

teamSchema.path("members").validate(
  function (members) {
    const userIds = members.map(
      (member) => member.user.toString()
    );

    return new Set(userIds).size === userIds.length;
  },
  "A user cannot be added to the same team twice."
);

teamSchema.pre("validate", function () {
  if (!this.owner) return;

  const ownerMember = this.members.find(
    (member) =>
      member.user.toString() === this.owner.toString()
  );

  if (!ownerMember) {
    this.members.push({
      user: this.owner,
      role: "Owner",
    });
  } else {
    ownerMember.role = "Owner";
  }

  for (const member of this.members) {
    if (
      member.user.toString() !== this.owner.toString() &&
      member.role === "Owner"
    ) {
      this.invalidate(
        "members",
        "A team can have only one owner."
      );
    }
  }
});

teamSchema.index({ owner: 1 });
teamSchema.index({ "members.user": 1 });

module.exports = mongoose.model("Team", teamSchema);