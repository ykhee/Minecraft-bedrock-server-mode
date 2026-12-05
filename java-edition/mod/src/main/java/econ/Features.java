package econ;

import econ.admin.AdminAccess;
import econ.admin.AdminGuide;
import econ.item.Death;
import econ.item.ReturnTicket;
import econ.land.Home;
import econ.land.Land;
import econ.land.Protect;
import econ.land.Ticket;
import econ.shop.Npc;
import econ.spawn.Spawn;
import econ.ui.Ui;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.fabricmc.fabric.api.entity.event.v1.ServerLivingEntityEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerEntityEvents;
import net.fabricmc.fabric.api.event.player.AttackEntityCallback;
import net.fabricmc.fabric.api.event.player.PlayerBlockBreakEvents;
import net.fabricmc.fabric.api.event.player.UseBlockCallback;
import net.fabricmc.fabric.api.event.player.UseEntityCallback;
import net.fabricmc.fabric.api.event.player.UseItemCallback;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.Relative;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.gamerules.GameRules;

/** 기능을 모두 연결해요 */
final class Features {
    private Features() {}

    /** 상점 NPC를 누르면 두 번 신호가 올 수 있어서 잠깐 동안은 한 번만 열어요 */
    private static final Map<UUID, Long> lastNpc = new HashMap<>();

    private static void openNpc(ServerPlayer p, Entity npc) {
        long now = Tasks.now();
        if (now - lastNpc.getOrDefault(p.getUUID(), -100L) < 5) return;
        lastNpc.put(p.getUUID(), now);
        Tasks.later(1, () -> Npc.open(p, npc));
    }

    /** 모드가 불러와질 때 (이벤트·명령어 등록) */
    static void register() {
        CommandRegistrationCallback.EVENT.register((d, ctx, sel) -> Commands.register(d));

        // ── 블록 ──
        PlayerBlockBreakEvents.BEFORE.register((level, player, pos, state, be) ->
            !(player instanceof ServerPlayer p) || Protect.allowBreak(p, level, pos));

        UseBlockCallback.EVENT.register((player, level, hand, hit) -> {
            if (!(player instanceof ServerPlayer p)) return InteractionResult.PASS;
            ItemStack item = p.getItemInHand(hand);
            if (Ticket.isTicket(item)) {
                // 땅 소유권으로는 블록을 놓거나 쓰지 않아요
                if (hand == InteractionHand.MAIN_HAND) Ticket.onTap(p, hit.getBlockPos());
                return InteractionResult.SUCCESS;
            }
            if (AdminGuide.blockUse(p, level, hit.getBlockPos(), item)) {
                Protect.resync(p, level, hit.getBlockPos());
                return InteractionResult.FAIL;
            }
            if (Protect.blockUse(p, level, hit, item)) return InteractionResult.FAIL;
            return InteractionResult.PASS;
        });

        UseItemCallback.EVENT.register((player, level, hand) -> {
            if (!(player instanceof ServerPlayer p)) return InteractionResult.PASS;
            ItemStack item = p.getItemInHand(hand);
            if (Ticket.isTicket(item)) {
                if (hand == InteractionHand.MAIN_HAND) Ticket.onUseAir(p);
                return InteractionResult.PASS;
            }
            if (AdminGuide.blockRead(p, item)) return InteractionResult.FAIL;
            if (Protect.bucketUse(p, level, item)) return InteractionResult.FAIL;
            ReturnTicket.onStartUse(p, item);
            return InteractionResult.PASS;
        });

        // ── 엔티티 ──
        UseEntityCallback.EVENT.register((player, level, hand, entity, hit) -> {
            if (!(player instanceof ServerPlayer p)) return InteractionResult.PASS;
            if (Npc.isNpc(entity)) {
                if (hand == InteractionHand.MAIN_HAND && hit == null) openNpc(p, entity);
                return InteractionResult.SUCCESS;
            }
            if (AdminGuide.entityHasBook(entity)) {
                AdminGuide.locked(p);
                return InteractionResult.FAIL;
            }
            if (Protect.entityUse(p, entity)) {
                p.inventoryMenu.sendAllDataToRemote();
                return InteractionResult.FAIL;
            }
            return InteractionResult.PASS;
        });

        AttackEntityCallback.EVENT.register((player, level, hand, entity, hit) -> {
            if (!(player instanceof ServerPlayer p)) return InteractionResult.PASS;
            if (Npc.isNpc(entity)) {
                // 폰에서 화면을 톡 누르면 공격이 되는 경우처럼, 치면 상점이 열려요
                openNpc(p, entity);
                return InteractionResult.FAIL;
            }
            if (Protect.entityAttack(p, entity)) return InteractionResult.FAIL;
            return InteractionResult.PASS;
        });

        ServerLivingEntityEvents.ALLOW_DAMAGE.register((victim, src, amount) -> {
            // 상점 NPC는 어떤 방법으로도 다치지 않아요
            if (Npc.isNpc(victim)) return false;
            return Protect.allowDamage(victim, src);
        });

        ServerLivingEntityEvents.AFTER_DEATH.register((entity, src) -> {
            if (entity instanceof ServerPlayer p) Death.onDeath(p, src);
        });

        ServerEntityEvents.ENTITY_LOAD.register((entity, level) -> {
            Spawn.onEntityLoad(entity, level);
            AdminGuide.onEntityLoad(entity);
            Protect.onEntityLoad(entity);
        });
    }

    /** 서버(월드)가 켜졌을 때 */
    static void onServerStarted(MinecraftServer s) {
        Tasks.every(100, State::saveIfDirty);
        Money.startHud();
        Ui.setup();
        Death.setup();
        if (Spawn.isBuilt()) EconMod.overworld().getGameRules().set(GameRules.RESPAWN_RADIUS, 0, s);
        Tasks.every(40, () -> {
            if (Spawn.isBuilt()) Npc.ensure(false);
        });
        Ticket.setup();
        Home.setup();
        ReturnTicket.setup();
        AdminAccess.setup();
        AdminGuide.setup();
        Protect.setup();
        Spawn.ensureBuilt();
    }

    static void onJoin(ServerPlayer p) {
        Money.rememberName(p);
        // 닉네임이 바뀌었으면 땅 주인 이름도 바꿔요
        for (Land l : State.landsOf(Money.id(p))) {
            if (!Money.name(p).equals(l.ownerName)) {
                l.ownerName = Money.name(p);
                State.markDirty();
            }
        }
        Spawn.ensureBuilt();
        if (!State.get().seen.add(Money.id(p))) return;
        State.markDirty();
        Integer f = Spawn.floorY();
        if (Spawn.isBuilt() && f != null && p.level().dimension() == Level.OVERWORLD) {
            ServerLevel level = EconMod.overworld();
            p.teleportTo(level, 0.5, f + 1, 0.5, Set.<Relative>of(), p.getYRot(), p.getXRot(), true);
        }
        p.sendSystemMessage(Ui.text("§e[경제 서버]§r 어서 오세요! 스폰 남쪽에 상점 3곳이 있어요."));
        p.sendSystemMessage(Ui.text("§7- 판매 상점에서 물건을 팔아 돈을 벌고, 구매 상점·특별 상점에서 써요."));
        p.sendSystemMessage(Ui.text("§7- 구매 상점의 '가이드북'에서 설명서 3권을 0원에 받을 수 있어요."));
    }

    static void onLeave(ServerPlayer p) {
        Ui.onLeave(p);
        Ticket.onLeave(p);
        Home.onLeave(p);
        ReturnTicket.onLeave(p);
        Protect.onLeave(p);
        lastNpc.remove(p.getUUID());
    }
}
