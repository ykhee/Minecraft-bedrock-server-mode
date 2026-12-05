package econ;

import com.mojang.brigadier.CommandDispatcher;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.exceptions.CommandSyntaxException;
import econ.admin.AdminMenu;
import econ.land.Home;
import econ.ui.Ui;
import econ.util.Format;
import econ.util.Rank;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.arguments.EntityArgument;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerPlayer;

/**
 * 명령어: /집 (/home), /송금 (/send), /순위 (/rank), /관리 (/admin).
 * 모두 누구나 쓸 수 있어요 (운영자 권한 필요 없음). /관리는 관리자가 아니면 아무 일도 일어나지 않아요.
 */
public final class Commands {
    private Commands() {}

    private static int run(CommandContext<CommandSourceStack> ctx, Consumer<ServerPlayer> action) {
        ServerPlayer p = ctx.getSource().getPlayer();
        if (p == null) {
            ctx.getSource().sendFailure(Component.literal("플레이어만 쓸 수 있어요."));
            return 0;
        }
        action.accept(p);
        return 1;
    }

    public static void register(CommandDispatcher<CommandSourceStack> d) {
        for (String name : List.of("집", "home")) {
            d.register(net.minecraft.commands.Commands.literal(name).executes(ctx -> run(ctx, Home::open)));
        }
        for (String name : List.of("순위", "rank")) {
            d.register(net.minecraft.commands.Commands.literal(name).executes(ctx -> run(ctx, Commands::ranking)));
        }
        // 관리자가 아니면 조용히 끝나요
        for (String name : List.of("관리", "admin")) {
            d.register(net.minecraft.commands.Commands.literal(name).executes(ctx -> {
                ServerPlayer p = ctx.getSource().getPlayer();
                if (p != null) AdminMenu.open(p);
                return 1;
            }));
        }
        for (String[] names : new String[][] {{"송금", "닉네임", "돈"}, {"send", "player", "amount"}}) {
            d.register(net.minecraft.commands.Commands.literal(names[0])
                .then(net.minecraft.commands.Commands.argument(names[1], EntityArgument.player())
                    .then(net.minecraft.commands.Commands.argument(names[2], IntegerArgumentType.integer())
                        .executes(ctx -> send(ctx, names[1], names[2])))));
        }
    }

    private static int send(CommandContext<CommandSourceStack> ctx, String targetArg, String amountArg) throws CommandSyntaxException {
        ServerPlayer from = ctx.getSource().getPlayer();
        if (from == null) {
            ctx.getSource().sendFailure(Component.literal("플레이어만 쓸 수 있어요."));
            return 0;
        }
        ServerPlayer to = EntityArgument.getPlayer(ctx, targetArg);
        int amount = IntegerArgumentType.getInteger(ctx, amountArg);
        if (amount < 1) {
            from.sendSystemMessage(Ui.text("§c1 이상의 정수만 보낼 수 있어요."));
            return 0;
        }
        if (to == from) {
            from.sendSystemMessage(Ui.text("§c자기 자신에게는 보낼 수 없어요."));
            return 0;
        }
        if (!Money.trySpend(Money.id(from), amount)) {
            from.sendSystemMessage(Ui.text("§c잔액이 모자라요. (보유 " + Format.won(Money.get(Money.id(from))) + ")"));
            return 0;
        }
        Money.add(Money.id(to), amount);
        Log.add("송금", List.of(Money.name(from), Money.name(to)), Money.name(from) + " → " + Money.name(to) + " " + Format.won(amount));
        from.sendSystemMessage(Ui.text("§a" + Money.name(to) + "님에게 " + Format.won(amount) + "을 보냈어요. §7(남은 돈 " + Format.won(Money.get(Money.id(from))) + ")"));
        to.sendSystemMessage(Ui.text("§a" + Money.name(from) + "님이 " + Format.won(amount) + "을 보냈어요. §7(보유 " + Format.won(Money.get(Money.id(to))) + ")"));
        return 1;
    }

    /** 돈 순위: 한 번이라도 접속한 모든 사람을 돈이 많은 순서로 보여줘요 */
    public static void ranking(ServerPlayer p) {
        List<Rank.Entry> entries = new ArrayList<>();
        for (Map.Entry<String, String> e : State.get().names.entrySet()) entries.add(new Rank.Entry(e.getKey(), e.getValue(), Money.get(e.getKey())));
        List<String> lines = new ArrayList<>();
        for (Rank.Ranked r : Rank.rank(entries)) {
            boolean me = r.entry().id().equals(Money.id(p));
            boolean online = EconMod.playerByName(r.entry().name()) != null;
            String dot = online ? "§a●" : "§8●";
            String text = r.rank() + "위  " + r.entry().name() + "  " + Format.won(r.entry().money());
            lines.add(dot + " " + (me ? "§e§l" + text + " (나)" : "§f" + text) + "§r");
        }
        Ui.notice(p, "돈 순위", (lines.isEmpty() ? "아직 아무도 없어요." : String.join("\n", lines)) + "\n\n§a●§r 접속 중  §8●§r 접속 안 함", null);
    }
}
